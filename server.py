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
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from uuid import UUID

ROOT = Path(__file__).resolve().parent
PORT = 4173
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
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/mail-mode":
            self.reply(200, {"mode": "smtp" if HOST else "internal"})
        else:
            super().do_GET()

    def do_POST(self):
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
    ThreadingHTTPServer(("127.0.0.1", PORT), Portal).serve_forever()
