import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Feedback, User
from app.scripts.make_admin import make_admin
from app.security import feedback_limiter, feedback_site_limiter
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
        {"message": "hi\u0000there"},  # PostgreSQL text cannot store NUL: 422, not a 500 at commit
    ],
)
def test_invalid_feedback_is_rejected(client: TestClient, db: Session, body):
    assert send(client, **body) == 422
    assert db.scalar(select(Feedback)) is None


def test_message_of_exactly_2000_characters_is_accepted(client: TestClient):
    assert send(client, message="x" * 2000) == 204


def test_honeypot_looks_like_success_but_saves_nothing(client: TestClient, db: Session):
    assert send(client, hp_field="http://spam.example") == 204
    assert db.scalar(select(Feedback)) is None


def test_rate_limit_per_ip(client: TestClient):
    assert all(send(client) == 204 for _ in range(5))
    response = client.post("/feedback", json={"message": "again"})
    assert response.status_code == 429
    assert "Retry-After" in response.headers


def test_site_wide_cap_across_ips(client: TestClient, monkeypatch):
    monkeypatch.setattr(feedback_site_limiter, "limit", 2)
    assert send(client) == send(client) == 204
    feedback_limiter.reset()  # as if the next one came from a new IP
    assert send(client) == 429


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


ADMIN_ROUTES = [
    ("GET", "/admin/feedback"),
    ("GET", "/admin/feedback/unread-count"),
    ("POST", "/admin/feedback/1/read"),
    ("DELETE", "/admin/feedback/1"),
    ("GET", "/admin/users"),
]


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_admin_routes_refuse_guests_and_normal_users(client: TestClient, db: Session, method: str, path: str):
    send(client, phone=SECRET_PHONE)
    guest = client.request(method, path)
    assert guest.status_code == 401  # not logged in
    register(client)
    user = client.request(method, path)
    assert user.status_code == 403
    assert SECRET_PHONE not in guest.text + user.text
    assert db.scalar(select(Feedback.is_read)) is False  # nothing changed or deleted


def as_admin(client: TestClient, db: Session) -> None:
    register(client, "boss")
    make_admin(db, "boss")


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_admin_responses_are_never_cached(client: TestClient, db: Session, method: str, path: str):
    send(client)
    as_admin(client, db)
    response = client.request(method, path.replace("/1", f"/{db.scalar(select(Feedback.id))}"))
    assert response.status_code in (200, 204)
    assert response.headers["cache-control"] == "no-store"


def test_admin_lists_feedback_newest_first_with_username_or_guest(client: TestClient, db: Session):
    send(client, message="from a guest", phone=SECRET_PHONE)
    register(client)
    send(client, message="from ada")
    client.cookies.clear()
    as_admin(client, db)
    items = client.get("/admin/feedback").json()
    assert [(i["message"], i["username"], i["phone"]) for i in items] == [
        ("from ada", "ada", None),
        ("from a guest", None, SECRET_PHONE),
    ]
    assert client.get("/admin/feedback/unread-count").json() == {"count": 2}


def test_admin_marks_read_and_deletes(client: TestClient, db: Session):
    send(client, message="one")
    send(client, message="two")
    as_admin(client, db)
    first, second = client.get("/admin/feedback").json()
    assert client.post(f"/admin/feedback/{first['id']}/read").status_code == 204
    assert client.get("/admin/feedback/unread-count").json() == {"count": 1}
    assert client.delete(f"/admin/feedback/{second['id']}").status_code == 204
    assert [(i["message"], i["is_read"]) for i in client.get("/admin/feedback").json()] == [("two", True)]
    assert client.get("/admin/feedback/unread-count").json() == {"count": 0}
    assert client.delete(f"/admin/feedback/{second['id']}").status_code == 404
    assert client.post("/admin/feedback/999999/read").status_code == 404


def test_feedback_outlives_a_deleted_account(client: TestClient, db: Session):
    register(client)
    send(client)
    db.delete(db.scalar(select(User).where(User.username == "ada")))
    db.commit()
    client.cookies.clear()
    as_admin(client, db)
    assert client.get("/admin/feedback").json()[0]["username"] is None
