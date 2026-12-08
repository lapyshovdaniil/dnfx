import tempfile
import time
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from telegram_backend import ApiError, TelegramFailure, TelegramService


class FakeTelegram:
    def __init__(self):
        self.messages = []
        self.failure = None

    def call(self, method, data=None):
        if self.failure:
            raise self.failure
        assert method == "sendMessage"
        self.messages.append(data)
        return {"message_id": len(self.messages)}


class TelegramTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.api = FakeTelegram()
        self.service = TelegramService(Path(self.temp.name) / "test.sqlite3", self.api)
        self.service.username = "dnfx_test_bot"
        self.scope = self.service.session(create=True)[0]

    def task(self, recipient=0):
        return {"id": str(uuid4()), "who": recipient, "title": "Проверить интеграцию", "description": "Тест", "due": "2026-12-09"}

    def claim(self, profile=0, user=123):
        link = self.service.create_link(self.scope, profile)
        token = parse_qs(urlparse(link["connectUrl"]).query)["start"][0]
        self.service.claim({"message": {"text": "/start " + token, "from": {"id": user, "first_name": "Test"}, "chat": {"id": user, "type": "private"}}})
        return link, token

    def connect(self, profile=0):
        link, _ = self.claim(profile)
        self.service.confirm(self.scope, profile, link["sessionId"])
        return link

    def test_requires_start_and_confirmation(self):
        link = self.service.create_link(self.scope, 0)
        with self.assertRaises(ApiError):
            self.service.confirm(self.scope, 0, link["sessionId"])
        self.assertFalse(self.service.status(self.scope, 0)["connected"])
        link, _ = self.claim()
        self.assertFalse(self.service.status(self.scope, 0)["connected"])
        self.assertIn("candidate", self.service.status(self.scope, 0)["pending"])
        self.service.confirm(self.scope, 0, link["sessionId"])
        self.assertTrue(self.service.status(self.scope, 0)["connected"])

    def test_wrong_profile_and_browser_cannot_confirm(self):
        link, _ = self.claim()
        stranger = self.service.session(create=True)[0]
        for scope, profile in [(stranger, 0), (self.scope, 1)]:
            with self.assertRaises(ApiError):
                self.service.confirm(scope, profile, link["sessionId"])
        self.assertFalse(self.service.status(stranger, 0)["connected"])

    def test_expired_link_cannot_be_confirmed(self):
        link, _ = self.claim()
        with self.service.db() as db:
            db.execute("UPDATE link_requests SET expires=?", (time.time() - 1,))
        with self.assertRaises(ApiError):
            self.service.confirm(self.scope, 0, link["sessionId"])

    def test_start_code_is_single_use_and_username_optional(self):
        link, token = self.claim(user=123)
        self.service.claim({"message": {"text": "/start " + token, "from": {"id": 456, "first_name": "Other"}, "chat": {"id": 456, "type": "private"}}})
        self.service.confirm(self.scope, 0, link["sessionId"])
        self.assertEqual(self.service.status(self.scope, 0)["account"]["telegramUserId"], "123")
        self.assertEqual(self.service.status(self.scope, 0)["account"]["username"], "")

    def test_no_notification_without_confirmed_link(self):
        self.claim()
        task = self.task()
        self.assertEqual(self.service.enqueue(self.scope, 1, [task])["deliveries"][0]["status"], "unlinked")
        count = len(self.api.messages)
        self.service.send_next()
        self.assertEqual(len(self.api.messages), count)

    def test_idempotent_enqueue_sends_once_and_hides_other_scope_receipts(self):
        self.connect()
        task = self.task()
        count = len(self.api.messages)
        self.service.enqueue(self.scope, 1, [task])
        self.service.enqueue(self.scope, 1, [task])
        self.service.send_next()
        self.service.send_next()
        self.assertEqual(len(self.api.messages), count + 1)
        self.assertEqual(self.service.receipts(self.scope, 1, [task["id"]])["deliveries"][0]["status"], "sent")
        stranger = self.service.session(create=True)[0]
        self.assertEqual(self.service.receipts(stranger, 1, [task["id"]])["deliveries"], [])

    def test_conflicting_task_id_is_rejected(self):
        task = self.task()
        self.service.enqueue(self.scope, 1, [task])
        task["title"] = "Changed"
        with self.assertRaises(ApiError) as error:
            self.service.enqueue(self.scope, 1, [task])
        self.assertEqual(error.exception.status, 409)

    def test_invalid_batch_rolls_back(self):
        valid, invalid = self.task(), self.task(recipient=99)
        with self.assertRaises(ApiError):
            self.service.enqueue(self.scope, 1, [valid, invalid])
        self.assertEqual(self.service.receipts(self.scope, 1, [valid["id"]])["deliveries"], [])

    def test_disconnect_cancels_queued_messages(self):
        self.connect()
        task = self.task()
        self.service.enqueue(self.scope, 1, [task])
        count = len(self.api.messages)
        self.service.disconnect(self.scope, 0)
        self.service.send_next()
        self.assertEqual(len(self.api.messages), count)
        self.assertEqual(self.service.receipts(self.scope, 1, [task["id"]])["deliveries"][0]["status"], "unlinked")

    def test_uncertain_delivery_is_not_retried(self):
        self.connect()
        task = self.task()
        self.service.enqueue(self.scope, 1, [task])
        self.api.failure = TelegramFailure()
        self.service.send_next()
        self.api.failure = None
        count = len(self.api.messages)
        self.service.send_next()
        self.assertEqual(len(self.api.messages), count)
        self.assertEqual(self.service.receipts(self.scope, 1, [task["id"]])["deliveries"][0]["status"], "unknown")

    def test_rate_limit_defers_retry(self):
        self.connect()
        task = self.task()
        self.service.enqueue(self.scope, 1, [task])
        self.api.failure = TelegramFailure(429, 30)
        self.service.send_next()
        with self.service.db() as db:
            row = db.execute("SELECT status,next_attempt FROM task_notifications").fetchone()
        self.assertEqual(row["status"], "queued")
        self.assertGreater(row["next_attempt"], time.time() + 20)

    def test_long_emoji_text_fits_telegram_message(self):
        self.connect()
        task = self.task()
        task.update(title="🚀" * 150, description="🚀" * 6000)
        self.service.enqueue(self.scope, 1, [task])
        self.service.send_next()
        self.assertLessEqual(len(self.api.messages[-1]["text"].encode("utf-16-le")) // 2, 4096)

    def test_telegram_account_cannot_bind_two_profiles(self):
        self.connect()
        link, _ = self.claim(profile=1)
        with self.assertRaises(ApiError):
            self.service.confirm(self.scope, 1, link["sessionId"])


if __name__ == "__main__":
    unittest.main()
