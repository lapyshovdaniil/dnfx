"""Loopback-only portal server with optional SMTP delivery."""
import hashlib
import json
import os
import smtplib
import sqlite3
import ssl
import threading
from datetime import date
from email.message import EmailMessage
from http.cookies import SimpleCookie
from urllib.parse import urlparse, parse_qs
from telegram_backend import TelegramService, TelegramAPI, ApiError, load_environment
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from uuid import UUID

ROOT = Path(__file__).resolve().parent
load_environment(ROOT)
PORT = int(os.getenv("PORTAL_PORT", "4173"))
TG = TelegramService(ROOT / "telegram.sqlite3", TelegramAPI(os.environ["TELEGRAM_BOT_TOKEN"]) if os.getenv("TELEGRAM_BOT_TOKEN") else None)
LOCK = threading.Lock()
HOST = os.getenv("PORTAL_SMTP_HOST", "")
NAMES = os.getenv("PORTAL_MAIL_DIRECTORY", "")


def deliver(payload):
    request_id = str(UUID(payload["id"]))
    applicant, recipient = payload["applicant"], payload["recipient"]
    start, end = (date.fromisoformat(payload[field]) for field in ("start", "end"))
    kind = payload["kind"]
    if applicant == recipient or end < start or kind not in (
        "Ежегодный отпуск", "Отпуск без сохранения зарплаты", "Больничный"
    ):
        raise ValueError
    if not HOST or not NAMES or not os.getenv("PORTAL_MAIL_FROM"):
        return 503, "Проверьте настройки отправителя и справочника рабочей почты."
    with open(NAMES, encoding="utf-8") as source:
        directory = json.load(source)
    if applicant not in directory or not directory.get(recipient):
        return 422, "В почтовом справочнике отсутствует сотрудник или адрес получателя."
    sender = os.environ["PORTAL_MAIL_FROM"]
    message = EmailMessage()
    message["From"] = sender
    message["To"] = directory[recipient]
    message["Subject"] = f"Согласование отпуска · {applicant}"
    message.set_content(f"{recipient}, добрый день!\n\n{applicant} просит согласовать период "
                        f"с {start:%d.%m.%Y} по {end:%d.%m.%Y}.\nВид отсутствия — {kind}.")
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    with LOCK, sqlite3.connect(ROOT / "mail-receipts.sqlite3") as db:
        db.execute("CREATE TABLE IF NOT EXISTS sent (id TEXT PRIMARY KEY, digest TEXT)")
        previous = db.execute("SELECT digest FROM sent WHERE id=?", (request_id,)).fetchone()
        if previous:
            return (200, "") if previous[0] == digest else (409, "Эта отправка уже завершена.")
        port = int(os.getenv("PORTAL_SMTP_PORT", "465"))
        context = ssl.create_default_context()
        smtp = (smtplib.SMTP_SSL(HOST, port, context=context, timeout=12) if port == 465
                else smtplib.SMTP(HOST, port, timeout=12))
        try:
            if port != 465:
                smtp.starttls(context=context)
            if os.getenv("PORTAL_SMTP_USER"):
                smtp.login(os.environ["PORTAL_SMTP_USER"], os.environ["PORTAL_SMTP_PASSWORD"])
            smtp.send_message(message)
            db.execute("INSERT INTO sent VALUES (?,?)", (request_id, digest))
            db.commit()
        finally:
            smtp.close()
    return 200, ""


class Portal(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "dist"), **kwargs)

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        if getattr(self, "new_telegram_cookie", None):
            self.send_header("Set-Cookie", "dnfx_local_session=" + self.new_telegram_cookie + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000")
        self.end_headers()
        self.wfile.write(body)

    def telegram_request(self):
        path = urlparse(self.path).path
        base = "/api/v1/integrations/telegram"
        notification = path == "/api/v1/tasks/notify"
        if path not in (base, base + "/link", base + "/link/confirm") and not notification:
            return False
        try:
            host = self.headers.get("Host", "")
            if host not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
                raise ApiError(403, "Тест Telegram доступен только на локальном сервере.")
            if self.command != "GET" and (self.headers.get("Origin") != f"http://{host}" or
                    self.headers.get("X-Requested-With") != "DNFX-Portal"):
                raise ApiError(403, "Откройте портал на локальном сервере.")
            raw_profile = self.headers.get("X-DNFX-Demo-Profile", "")
            if raw_profile not in ("0", "1", "2", "3", "4"):
                raise ApiError(422, "Выберите демо-профиль в портале.")
            profile = int(raw_profile)
            cookies = SimpleCookie(self.headers.get("Cookie", ""))
            cookie = cookies.get("dnfx_local_session")
            scope, created = TG.session(cookie.value if cookie else None, create=self.command == "GET" and path == base)
            if created:
                self.new_telegram_cookie = scope
            data = {}
            if self.command != "GET":
                if self.headers.get_content_type() != "application/json":
                    raise ApiError(415, "Ожидается JSON.")
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 65536:
                    raise ApiError(413, "Слишком большой запрос.")
                data = json.loads(self.rfile.read(length))
                if not isinstance(data, dict):
                    raise ApiError(422, "Некорректный запрос.")
            if self.command == "GET" and path == base:
                result = TG.status(scope, profile)
            elif self.command == "POST" and path == base + "/link":
                result = TG.create_link(scope, profile)
            elif self.command == "POST" and path == base + "/link/confirm":
                result = TG.confirm(scope, profile, data.get("sessionId"))
            elif self.command == "DELETE" and path == base + "/link":
                result = TG.cancel(scope, profile, data.get("sessionId"))
            elif self.command == "DELETE" and path == base:
                result = TG.disconnect(scope, profile)
            elif notification and self.command == "POST":
                result = TG.enqueue(scope, profile, data.get("tasks"))
            elif notification and self.command == "GET":
                ids = parse_qs(urlparse(self.path).query).get("ids", [""])[0].split(",")
                result = TG.receipts(scope, profile, ids)
            else:
                raise ApiError(405, "Метод не поддерживается.")
            self.reply(200, result)
        except ApiError as exc:
            self.reply(exc.status, {"error": exc.message})
        except (ValueError, KeyError, TypeError, AttributeError):
            self.reply(422, {"error": "Проверьте данные запроса."})
        except sqlite3.Error:
            self.reply(503, {"error": "Хранилище временно недоступно."})
        return True

    def do_DELETE(self):
        if not self.telegram_request():
            self.send_error(404)

    def do_GET(self):
        if self.telegram_request():
            return
        if self.path == "/api/mail-mode":
            self.reply(200, {"mode": "smtp" if HOST else "internal"})
        else:
            super().do_GET()

    def do_POST(self):
        if self.telegram_request():
            return
        if self.path != "/api/leave-mail":
            return self.send_error(404)
        host = self.headers.get("Host", "")
        if host not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}") or self.headers.get("Origin") != f"http://{host}":
            return self.send_error(403)
        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                return self.send_error(413)
            data = json.loads(self.rfile.read(length))
            status, error = deliver(data)
        except (ValueError, KeyError, TypeError, AttributeError):
            status, error = 422, "Проверьте данные заявки и настройки корпоративной почты."
        except (OSError, sqlite3.Error, smtplib.SMTPException):
            status, error = 502, "Не удалось подтвердить отправку. Проверьте подключение к корпоративной почте."
        self.reply(status, {"error": error} if error else {"sent": True})


if __name__ == "__main__":
    TG.start()
    ThreadingHTTPServer(("127.0.0.1", PORT), Portal).serve_forever()
