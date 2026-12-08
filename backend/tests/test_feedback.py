import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Feedback, User
from tests.test_admin import register

SECRET_PHONE = "+962 79 123 4567"


def send(client: TestClient, **body) -> int:
    return client.post("/feedback", json={"message": "Great app", **body}).status_code


def test_guest_sends_feedback(client: TestClient, db: Session):
    assert send(client, message="  شكرا\nthanks  ", phone=SECRET_PHONE) == 204
    row = db.scalar(select(Feedback))
    assert (row.message, row.phone, row.user_id, row.is_read) == ("شكرا\nthanks", SECRET_PHONE, None, False)


def test_logged_in_user_is_attached(client: TestClient, db: Session):
    register(client)
    assert send(client) == 204
    assert db.scalar(select(Feedback.user_id)) == db.scalar(select(User.id))


@pytest.mark.parametrize("phone", [None, "", "   "])
def test_phone_is_optional(client: TestClient, db: Session, phone):
    assert send(client, phone=phone) == 204
    assert db.scalar(select(Feedback.phone)) is None


@pytest.mark.parametrize(
    "body",
    [
        {"message": ""},
        {"message": "   "},
        {"message": "x" * 2001},
        {"phone": "123"},  # too few digits
        {"phone": "1234567890123456"},  # too many digits
        {"phone": "call me maybe"},
        {"phone": "+1 555 <script>"},
    ],
)
def test_invalid_feedback_is_rejected(client: TestClient, db: Session, body):
    assert send(client, **body) == 422
    assert db.scalar(select(Feedback)) is None


def test_message_of_exactly_2000_characters_is_accepted(client: TestClient):
    assert send(client, message="x" * 2000) == 204


def test_honeypot_looks_like_success_but_saves_nothing(client: TestClient, db: Session):
    assert send(client, website="http://spam.example") == 204
    assert db.scalar(select(Feedback)) is None


def test_rate_limit_per_ip(client: TestClient):
    assert all(send(client) == 204 for _ in range(5))
    response = client.post("/feedback", json={"message": "again"})
    assert response.status_code == 429
    assert "Retry-After" in response.headers


def test_needs_the_csrf_header(client: TestClient):
    assert client.post("/feedback", json={"message": "x"}, headers={"X-Requested-With": ""}).status_code == 403


@pytest.mark.parametrize("method", ["GET", "PUT", "DELETE"])
def test_no_way_to_read_feedback_from_the_public_endpoint(client: TestClient, method: str):
    send(client)
    assert client.request(method, "/feedback").status_code == 405


def test_message_and_phone_never_reach_the_logs(client: TestClient, caplog):
    caplog.set_level(logging.DEBUG)
    send(client, message="private words", phone=SECRET_PHONE)
    send(client, message="private words", phone="bad phone")  # the 422 path too
    assert "private words" not in caplog.text
    assert "4567" not in caplog.text
