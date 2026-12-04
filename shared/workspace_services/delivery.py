"""Optional email delivery using only the verified Axios account address."""

from email.message import EmailMessage
import logging
import os
import smtplib
import ssl

import psycopg
from psycopg.rows import dict_row

log = logging.getLogger("axios.notification")


def send(recipient, event_id):
    sender = os.environ["AXIOS_SMTP_FROM"]
    email = EmailMessage()
    email["From"] = sender
    email["To"] = recipient
    email["Subject"] = "New Axios notification"
    email["Message-ID"] = f"<axios-{event_id}@{sender.rsplit('@', 1)[-1]}>"
    email.set_content(
        "Sign in to Axios and open Notification Center to review your inbox."
    )
    with smtplib.SMTP_SSL(
        os.environ["AXIOS_SMTP_HOST"],
        int(os.getenv("AXIOS_SMTP_PORT", "465")),
        timeout=8,
        context=ssl.create_default_context(),
    ) as smtp:
        if username := os.getenv("AXIOS_SMTP_USER"):
            smtp.login(username, os.environ["AXIOS_SMTP_PASSWORD"])
        smtp.send_message(email, from_addr=sender, to_addrs=[recipient])


def run_one(db, deliver=send):
    claim = db.execute("select * from notify.claim_email()").fetchone()
    if not claim:
        return False
    key = (claim["id"], claim["token"])
    recipient = db.execute(
        "select notify.email_recipient(%s,%s) as address", key
    ).fetchone()["address"]
    outcome = "cancelled"
    if recipient:
        try:
            deliver(recipient, claim["id"])
            outcome = "sent"
        except smtplib.SMTPRecipientsRefused:
            outcome = "failed"
        except smtplib.SMTPResponseException as error:
            outcome = "retry" if 400 <= error.smtp_code < 500 else "failed"
        except (smtplib.SMTPException, OSError):
            outcome = "retry"
        except (ValueError, KeyError):
            outcome = "failed"
    if not db.execute(
        "select notify.finish_email(%s,%s,%s) as accepted", (*key, outcome)
    ).fetchone()["accepted"]:
        log.warning("notification_lease_expired id=%s", claim["id"])
    return True


def poll(dsn, check_role, stop):
    while not stop.is_set():
        try:
            with psycopg.connect(
                dsn, autocommit=True, row_factory=dict_row, connect_timeout=5
            ) as db:
                check_role(db)
                while not stop.is_set():
                    if not run_one(db):
                        stop.wait(3)
        except psycopg.Error as exc:
            log.warning("notification_database_error type=%s", type(exc).__name__)
            stop.wait(5)
