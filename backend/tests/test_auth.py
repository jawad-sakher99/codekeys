from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import User
from app.security import COOKIE_NAME, RateLimiter

ADA = {"username": "Ada", "email": "Ada@Example.com", "password": "correct horse"}


def register(client: TestClient, **over) -> dict:
    response = client.post("/auth/register", json={**ADA, **over})
    assert response.status_code == 201, response.text
    return response.json()


def test_register_logs_in_with_an_httponly_cookie(client: TestClient, db: Session):
    user = register(client)
    assert user["username"] == "ada"  # normalized to lowercase
    assert user["email"] == "ada@example.com"
    cookie = client.cookies.get(COOKIE_NAME)
    assert cookie
    set_cookie = client.post("/auth/login", json={"login": "ada", "password": ADA["password"]}).headers["set-cookie"]
    assert "HttpOnly" in set_cookie
    assert "SameSite=lax" in set_cookie
    assert client.get("/auth/me").json()["username"] == "ada"


def test_password_is_stored_hashed(client: TestClient, db: Session):
    register(client)
    stored = db.scalar(select(User.password_hash))
    assert ADA["password"] not in stored
    assert stored.startswith("$2")  # bcrypt


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("username", "ab"),
        ("username", "has space"),
        ("email", "not-an-email"),
        ("password", "short"),
        ("password", "é" * 37),
    ],  # 74 bytes: over bcrypt's 72-byte limit
)
def test_register_validates_input(client: TestClient, field: str, value: str):
    assert client.post("/auth/register", json={**ADA, field: value}).status_code == 422


def test_duplicate_username_or_email_is_rejected_case_insensitively(client: TestClient):
    register(client)
    r1 = client.post("/auth/register", json={**ADA, "username": "ADA", "email": "other@example.com"})
    assert (r1.status_code, r1.json()["detail"]) == (409, "Username is taken")
    r2 = client.post("/auth/register", json={**ADA, "username": "other", "email": "ADA@example.COM"})
    assert (r2.status_code, r2.json()["detail"]) == (409, "Email is already registered")


@pytest.mark.parametrize("login", ["ada", "ADA", "ada@example.com"])
def test_login_by_username_or_email(client: TestClient, login: str):
    register(client)
    client.cookies.clear()
    response = client.post("/auth/login", json={"login": login, "password": ADA["password"]})
    assert response.status_code == 200
    assert client.get("/auth/me").status_code == 200


def test_wrong_password_and_unknown_user_get_the_same_answer(client: TestClient):
    register(client)
    client.cookies.clear()
    wrong = client.post("/auth/login", json={"login": "ada", "password": "nope-nope"})
    unknown = client.post("/auth/login", json={"login": "nobody", "password": "nope-nope"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Wrong username or password"}
    assert COOKIE_NAME not in client.cookies


def test_a_password_over_72_bytes_is_a_wrong_password_not_a_crash(client: TestClient):
    register(client)
    for login in ("ada", "nobody"):
        response = client.post("/auth/login", json={"login": login, "password": "a" * 100})
        assert response.status_code == 401


def test_logout_clears_the_session(client: TestClient):
    register(client)
    assert client.post("/auth/logout").status_code == 204
    assert client.get("/auth/me").status_code == 401


def test_me_without_cookie_is_401(client: TestClient):
    assert client.get("/auth/me").status_code == 401


def _token(user_id: int, secret: str, expires_in: timedelta, typ: str | None = "login") -> str:
    now = datetime.now(UTC)
    payload = {"sub": str(user_id), "iat": now, "exp": now + expires_in} | ({"typ": typ} if typ else {})
    return jwt.encode(payload, secret, algorithm="HS256")


def test_expired_forged_or_garbage_tokens_are_rejected(client: TestClient):
    user_id = register(client)["id"]
    secret = get_settings().jwt_secret
    for token in [
        _token(user_id, secret, timedelta(seconds=-10)),  # expired
        _token(user_id, "another-secret-" + "y" * 40, timedelta(days=1)),  # signed by someone else
        "not-a-jwt",
        _token(user_id, secret, timedelta(days=1), typ=None),  # right key, but not a login token
        _token(user_id, secret, timedelta(days=1), typ="run"),
    ]:
        client.cookies.clear()  # drop the real session from register
        client.cookies.set(COOKIE_NAME, token)
        assert client.get("/auth/me").status_code == 401
    client.cookies.clear()
    client.cookies.set(COOKIE_NAME, _token(user_id, secret, timedelta(days=1)))
    assert client.get("/auth/me").status_code == 200


def test_login_is_rate_limited_per_account(client: TestClient):
    register(client)
    for _ in range(10):
        assert client.post("/auth/login", json={"login": "ada", "password": "wrong-pass"}).status_code == 401
    blocked = client.post("/auth/login", json={"login": "ada", "password": ADA["password"]})
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0


def test_account_limit_counts_failures_only_and_is_cleared_by_success(client: TestClient):
    register(client)
    for _ in range(9):
        client.post("/auth/login", json={"login": "ada", "password": "wrong-pass"})
    # a success clears the account's failures...
    assert client.post("/auth/login", json={"login": "ada@example.com", "password": ADA["password"]}).status_code == 200
    # ...and logging in with the email counts against the same account as the username
    client.post("/auth/login", json={"login": "ada@example.com", "password": "wrong-pass"})
    assert client.post("/auth/login", json={"login": "ada", "password": ADA["password"]}).status_code == 200


def test_login_is_rate_limited_per_ip(client: TestClient):
    for i in range(30):
        client.post("/auth/login", json={"login": f"guess{i}", "password": "wrong-pass"})
    assert client.post("/auth/login", json={"login": "someone", "password": "x"}).status_code == 429


def test_register_is_rate_limited_per_ip(client: TestClient):
    for i in range(10):
        client.post("/auth/register", json={**ADA, "username": f"user{i}", "email": f"u{i}@example.com"})
    assert (
        client.post("/auth/register", json={**ADA, "username": "late", "email": "late@example.com"}).status_code == 429
    )


def test_register_honeypot_looks_like_success_but_creates_nothing(client: TestClient, db: Session):
    response = client.post("/auth/register", json={**ADA, "hp_field": "http://spam.example"})
    assert response.status_code == 201
    assert response.json()["username"] == "ada"
    assert COOKIE_NAME not in response.cookies  # not logged in
    assert db.scalar(select(User)) is None
    assert client.get("/auth/me").status_code == 401


def test_honeypot_sign_ups_still_count_for_the_rate_limit(client: TestClient):
    for i in range(10):
        client.post("/auth/register", json={**ADA, "username": f"bot{i}", "email": f"b{i}@x.io", "hp_field": "x"})
    assert client.post("/auth/register", json=ADA).status_code == 429


def test_rate_limiter_window_slides():
    limiter = RateLimiter(limit=2, window=10)
    assert limiter.hit("k", now=0) is None
    assert limiter.hit("k", now=1) is None
    assert limiter.hit("k", now=2) == pytest.approx(8)
    assert limiter.hit("other", now=2) is None  # keys are independent
    assert limiter.hit("k", now=10.5) is None  # the first hit left the window


def test_rate_limiter_forgets_old_keys_when_it_grows():
    limiter = RateLimiter(limit=2, window=10, max_keys=3)
    for i in range(4):
        limiter.hit(f"old{i}", now=0)
    limiter.hit("new", now=100)  # over max_keys: the expired keys are swept
    assert set(limiter._hits) == {"new"}


def test_register_race_on_the_unique_constraint_is_a_409(client: TestClient, db: Session, monkeypatch):
    register(client)
    client.cookies.clear()
    # simulate the race: the "is it taken?" checks see nothing, the database unique constraint still holds
    monkeypatch.setattr(db, "scalar", lambda *a, **k: None)
    response = client.post("/auth/register", json={**ADA, "email": "other@example.com"})
    assert response.status_code == 409
    assert response.json()["detail"] == "Username or email is already registered"
