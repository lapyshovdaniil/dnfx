"""Loopback-only Telegram sandbox. No corporate authentication is implied.

Connections are scoped to a random HttpOnly browser session + demo profile.
Do not expose these handlers on a public host: demo profile selection is not auth.
"""
from contextlib import contextmanager
import hashlib
import json
import os
import secrets
import sqlite3
import threading
import time
from datetime import date
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import UUID, uuid4

NAMES = ["Николай Котов", "Ирина Белова", "Дмитрий Левин", "Антон Крылов", "Роман Титов"]


def load_environment(root):
    path = root / ".env"
    if path.is_file():
        for line in path.read_text().splitlines():
            name, sep, value = line.partition("=")
            if sep and name.strip() in ("TELEGRAM_BOT_TOKEN",):
                os.environ.setdefault(name.strip(), value.strip().strip("\"'"))


class ApiError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message
        super().__init__(message)


class TelegramFailure(Exception):
    def __init__(self, code=0, retry_after=0):
        self.code, self.retry_after = code, retry_after
        super().__init__("Telegram request failed")


class TelegramAPI:
    def __init__(self, token):
        self.token = token

    def call(self, method, data=None):
        request = Request("https://api.telegram.org/bot" + self.token + "/" + method,
                          data=json.dumps(data or {}).encode(),
                          headers={"Content-Type": "application/json"})
        try:
            with urlopen(request, timeout=30) as response:
                result = json.load(response)
        except HTTPError as exc:
            try:
                result = json.loads(exc.read())
                raise TelegramFailure(result.get("error_code", exc.code),
                                      result.get("parameters", {}).get("retry_after", 0)) from None
            except (ValueError, TypeError):
                raise TelegramFailure(exc.code) from None
        except (URLError, OSError, ValueError):
            raise TelegramFailure() from None
        if not result.get("ok"):
            raise TelegramFailure(result.get("error_code", 0))
        return result["result"]


class TelegramService:
    def __init__(self, database, api=None):
        self.database, self.api = str(database), api
        self.username = None
        self.lock = threading.RLock()
        self.halt = threading.Event()
        with self.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS browser_sessions(scope TEXT PRIMARY KEY, expires REAL);
                CREATE TABLE IF NOT EXISTS telegram_links(
                    scope TEXT, profile INTEGER, user_id TEXT UNIQUE, chat_id TEXT,
                    display_name TEXT, username TEXT, PRIMARY KEY(scope,profile));
                CREATE TABLE IF NOT EXISTS link_requests(
                    id TEXT PRIMARY KEY, token_hash TEXT UNIQUE, scope TEXT, profile INTEGER,
                    expires REAL, user_id TEXT, chat_id TEXT, display_name TEXT, username TEXT);
                CREATE TABLE IF NOT EXISTS task_notifications(
                    scope TEXT, id TEXT, sender INTEGER, recipient INTEGER, digest TEXT,
                    payload TEXT, status TEXT, chat_id TEXT, message_id TEXT, next_attempt REAL DEFAULT 0,
                    PRIMARY KEY(scope,id));
                CREATE TABLE IF NOT EXISTS telegram_cursor(singleton INTEGER PRIMARY KEY, offset INTEGER);
                INSERT OR IGNORE INTO telegram_cursor VALUES(1,0);
            """)
            # A send interrupted by process shutdown has an uncertain result; never send it twice.
            db.execute("UPDATE task_notifications SET status='unknown' WHERE status='sending'")

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.database, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def session(self, value=None, create=False):
        now = time.time()
        with self.lock, self.db() as db:
            if value and db.execute("SELECT 1 FROM browser_sessions WHERE scope=? AND expires>?", (value, now)).fetchone():
                return value, False
            if not create:
                raise ApiError(401, "Откройте настройки Telegram в этом браузере и повторите попытку.")
            value = secrets.token_urlsafe(32)
            db.execute("INSERT INTO browser_sessions VALUES(?,?)", (value, now + 30 * 86400))
            return value, True

    def ready(self):
        if not self.api or not self.username:
            raise ApiError(503, "Бот ещё не запущен. Проверьте настройку локального сервера.")

    def status(self, scope, profile):
        if not self.api or not self.username:
            return {"available": False}
        result = {"available": True, "mode": "local-demo", "employeeId": str(profile),
                  "botUsername": self.username, "connected": False}
        with self.lock, self.db() as db:
            row = db.execute("SELECT * FROM telegram_links WHERE scope=? AND profile=?", (scope, profile)).fetchone()
            if row:
                result.update(connected=True, account=self.account(row))
            else:
                row = db.execute("SELECT * FROM link_requests WHERE scope=? AND profile=? AND expires>?", (scope, profile, time.time())).fetchone()
                if row and row["user_id"]:
                    result["pending"] = {"sessionId": row["id"], "candidate": self.account(row)}
        return result

    @staticmethod
    def account(row):
        return {"telegramUserId": row["user_id"], "displayName": row["display_name"], "username": row["username"]}

    def create_link(self, scope, profile):
        self.ready()
        token, request_id = secrets.token_urlsafe(32), str(uuid4())
        expires = time.time() + 300
        with self.lock, self.db() as db:
            if db.execute("SELECT 1 FROM telegram_links WHERE scope=? AND profile=?", (scope, profile)).fetchone():
                raise ApiError(409, "Сначала отключите текущий Telegram-аккаунт.")
            db.execute("DELETE FROM link_requests WHERE scope=? AND profile=?", (scope, profile))
            db.execute("INSERT INTO link_requests(id,token_hash,scope,profile,expires) VALUES(?,?,?,?,?)",
                       (request_id, hashlib.sha256(token.encode()).hexdigest(), scope, profile, expires))
        return {"sessionId": request_id, "connectUrl": "https://t.me/" + self.username + "?start=" + token,
                "expiresAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(expires))}

    def claim(self, update):
        message = update.get("message", {})
        sender, chat = message.get("from", {}), message.get("chat", {})
        text = message.get("text", "")
        if chat.get("type") != "private" or sender.get("is_bot") or not sender.get("id"):
            return
        command, _, token = text.partition(" ")
        if command.split("@")[0] != "/start":
            return
        response = "Откройте настройки Telegram в портале DNFX и воспользуйтесь персональной ссылкой подключения."
        if token:
            digest = hashlib.sha256(token.strip().encode()).hexdigest()
            with self.lock, self.db() as db:
                row = db.execute("SELECT * FROM link_requests WHERE token_hash=? AND expires>? AND user_id IS NULL", (digest, time.time())).fetchone()
                if row:
                    name = " ".join(str(sender.get(key, "")) for key in ("first_name", "last_name")).strip()[:150]
                    db.execute("UPDATE link_requests SET user_id=?,chat_id=?,display_name=?,username=? WHERE id=?",
                               (str(sender["id"]), str(chat["id"]), name, str(sender.get("username", ""))[:64], row["id"]))
                    response = "Telegram найден. Вернитесь в портал DNFX и подтвердите свой аккаунт. До подтверждения уведомления отправляться не будут."
                else:
                    response = "Ссылка уже использована или срок её действия истёк. Создайте новую ссылку в настройках портала DNFX."
        try:
            self.api.call("sendMessage", {"chat_id": str(chat["id"]), "text": response})
        except TelegramFailure:
            pass

    def confirm(self, scope, profile, request_id):
        self.ready()
        with self.lock, self.db() as db:
            row = db.execute("SELECT * FROM link_requests WHERE id=? AND scope=? AND profile=? AND expires>? AND user_id IS NOT NULL",
                             (request_id, scope, profile, time.time())).fetchone()
            if not row:
                raise ApiError(409, "Запрос истёк или ещё не подтверждён в Telegram.")
            existing = db.execute("SELECT scope,profile FROM telegram_links WHERE user_id=? OR (scope=? AND profile=?)",
                                  (row["user_id"], scope, profile)).fetchone()
            if existing:
                raise ApiError(409, "Этот Telegram или профиль уже подключён. Сначала отключите прежнюю привязку.")
            db.execute("INSERT INTO telegram_links VALUES(?,?,?,?,?,?)",
                       (scope, profile, row["user_id"], row["chat_id"], row["display_name"], row["username"]))
            db.execute("DELETE FROM link_requests WHERE scope=? AND profile=?", (scope, profile))
        return {"ok": True}

    def cancel(self, scope, profile, request_id):
        with self.lock, self.db() as db:
            db.execute("DELETE FROM link_requests WHERE id=? AND scope=? AND profile=?", (request_id, scope, profile))
        return {"ok": True}

    def disconnect(self, scope, profile):
        with self.lock, self.db() as db:
            db.execute("DELETE FROM telegram_links WHERE scope=? AND profile=?", (scope, profile))
            db.execute("DELETE FROM link_requests WHERE scope=? AND profile=?", (scope, profile))
            db.execute("UPDATE task_notifications SET status='unlinked' WHERE scope=? AND recipient=? AND status='queued'", (scope, profile))
        return {"ok": True}

    def enqueue(self, scope, sender, tasks):
        self.ready()
        if not isinstance(tasks, list) or not 1 <= len(tasks) <= 4:
            raise ApiError(422, "Выберите от одного до четырёх исполнителей.")
        validated = []
        for task in tasks:
            try:
                task_id = str(UUID(task["id"]))
                recipient = task["who"]
                if type(recipient) is not int or recipient not in range(len(NAMES)) or recipient == sender:
                    raise ValueError
                title, description = task["title"].strip(), task.get("description", "").strip()
                if not 1 <= len(title) <= 150 or len(description) > 6000:
                    raise ValueError
                due = date.fromisoformat(task["due"]).isoformat()
                data = {"id": task_id, "who": recipient, "title": title, "description": description, "due": due}
                payload = json.dumps(data, sort_keys=True, ensure_ascii=False)
                validated.append((task_id, recipient, hashlib.sha256((str(sender) + payload).encode()).hexdigest(), payload))
            except (KeyError, ValueError, TypeError, AttributeError):
                raise ApiError(422, "Проверьте данные поручения.") from None
        with self.lock, self.db() as db:
            for task_id, recipient, digest, payload in validated:
                previous = db.execute("SELECT digest FROM task_notifications WHERE scope=? AND id=?", (scope, task_id)).fetchone()
                if previous and previous["digest"] != digest:
                    raise ApiError(409, "Поручение с этим идентификатором уже существует.")
                if previous:
                    continue
                connected = db.execute("SELECT chat_id FROM telegram_links WHERE scope=? AND profile=?", (scope, recipient)).fetchone()
                db.execute("INSERT INTO task_notifications(scope,id,sender,recipient,digest,payload,status,chat_id) VALUES(?,?,?,?,?,?,?,?)",
                           (scope, task_id, sender, recipient, digest, payload, "queued" if connected else "unlinked", connected["chat_id"] if connected else None))
        return self.receipts(scope, sender, [item[0] for item in validated])

    def receipts(self, scope, sender, ids):
        with self.lock, self.db() as db:
            result = []
            for task_id in ids[:4]:
                row = db.execute("SELECT id,status FROM task_notifications WHERE scope=? AND sender=? AND id=?", (scope, sender, task_id)).fetchone()
                if row:
                    result.append(dict(row))
        return {"deliveries": result}

    def send_next(self):
        if not self.username:
            return
        with self.lock, self.db() as db:
            row = db.execute("SELECT * FROM task_notifications WHERE status='queued' AND next_attempt<=? LIMIT 1", (time.time(),)).fetchone()
            if not row:
                return
            binding = db.execute("SELECT chat_id FROM telegram_links WHERE scope=? AND profile=?", (row["scope"], row["recipient"])).fetchone()
            if not binding or binding["chat_id"] != row["chat_id"]:
                db.execute("UPDATE task_notifications SET status='unlinked' WHERE scope=? AND id=?", (row["scope"], row["id"]))
                return
            db.execute("UPDATE task_notifications SET status='sending' WHERE scope=? AND id=?", (row["scope"], row["id"]))
        task = json.loads(row["payload"])
        # Telegram text limit is 4096; keep the essential task fields and truncate description.
        text = ("DNFX BOT · Новое поручение\n\n" + task["title"] + "\n\nОт: " + NAMES[row["sender"]] +
                "\nКому: " + NAMES[row["recipient"]] + "\nСрок: " + date.fromisoformat(task["due"]).strftime("%d.%m.%Y"))
        if task["description"]:
            text += "\n\n" + task["description"][:1800]
        text += "\n\nТестовое поручение из локального портала DNFX."
        if len(text.encode("utf-16-le")) > 7600:
            text = text.encode("utf-16-le")[:7600].decode("utf-16-le", errors="ignore") + "…"
        status, message_id, retry = "sent", None, 0
        try:
            result = self.api.call("sendMessage", {"chat_id": row["chat_id"], "text": text})
            message_id = str(result["message_id"])
        except TelegramFailure as exc:
            status = "queued" if exc.code == 429 else "failed" if exc.code else "unknown"
            retry = time.time() + max(2, min(exc.retry_after or 10, 3600))
        with self.lock, self.db() as db:
            db.execute("UPDATE task_notifications SET status=?,message_id=?,next_attempt=? WHERE scope=? AND id=?",
                       (status, message_id, retry, row["scope"], row["id"]))

    def start(self):
        if not self.api:
            return
        threading.Thread(target=self.poll, daemon=True, name="dnfx-telegram-poll").start()
        threading.Thread(target=self.deliver_loop, daemon=True, name="dnfx-telegram-delivery").start()

    def poll(self):
        while not self.halt.is_set():
            try:
                if not self.username:
                    self.username = self.api.call("getMe")["username"]
                with self.db() as db:
                    offset = db.execute("SELECT offset FROM telegram_cursor WHERE singleton=1").fetchone()[0]
                updates = self.api.call("getUpdates", {"offset": offset, "timeout": 20, "allowed_updates": ["message"]})
                for update in updates:
                    self.claim(update)
                    with self.db() as db:
                        db.execute("UPDATE telegram_cursor SET offset=? WHERE singleton=1", (update["update_id"] + 1,))
            except (TelegramFailure, sqlite3.Error, KeyError, TypeError):
                self.halt.wait(5)

    def deliver_loop(self):
        while not self.halt.wait(1):
            try:
                self.send_next()
            except (sqlite3.Error, ValueError, KeyError, TypeError):
                self.halt.wait(2)
