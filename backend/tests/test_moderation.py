"""Phase 14: admins and blocked users never rank; admins can block, unblock and delete normal accounts."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.main import app
from app.models import Attempt, Feedback, User
from app.scripts.make_admin import make_admin
from app.security import COOKIE_NAME, create_token
from tests.test_admin import register
from tests.test_leaderboard import add_test, langs, make_user  # noqa: F401 (langs is a fixture)

PASSWORD = "correct horse"


@pytest.fixture
def boss(db: Session) -> Iterator[TestClient]:
    """A second browser, logged in as an admin, next to `client` (the member being moderated)."""
    other = TestClient(app, headers={"X-Requested-With": "codekeys"})
    register(other, "boss")
    make_admin(db, "boss")
    yield other


def ada_id(db: Session) -> int:
    return db.scalar(select(User.id).where(User.username == "ada"))


def login(client: TestClient, name: str = "ada"):
    client.cookies.clear()
    return client.post("/auth/login", json={"login": name, "password": PASSWORD})


# --- leaderboard


def test_admins_and_blocked_users_never_rank(client: TestClient, db: Session, langs):  # noqa: F811
    admin, blocked, member = make_user(db, "root"), make_user(db, "spammer"), make_user(db, "ada")
    admin.is_admin, blocked.is_blocked = True, True
    add_test(db, admin, langs["git"], wpm=200)
    add_test(db, blocked, langs["git"], wpm=150)
    add_test(db, member, langs["git"], wpm=40)
    db.commit()

    client.cookies.set(COOKIE_NAME, create_token(admin.id))
    body = client.get("/leaderboard/git").json()
    assert [r["username"] for r in body["entries"]] == ["ada"]
    assert body["you"] is None  # no "your rank" row for an admin
    # the admin's result is still saved and counts on their own progress page
    assert [p["wpm"] for p in client.get("/stats").json()["history"]] == [200]


# --- block / unblock


def test_a_blocked_user_is_rejected_on_the_next_request_and_cannot_log_in(
    client: TestClient, db: Session, boss: TestClient
):
    register(client)
    assert client.get("/progress").status_code == 200
    assert boss.post(f"/admin/users/{ada_id(db)}/block").status_code == 204

    # the same browser, still holding its cookie: refused at once, and the cookie is removed
    response = client.get("/progress")
    assert (response.status_code, response.json()) == (401, {"detail": "This account is blocked"})
    assert 'codekeys_session=""' in response.headers["set-cookie"] or "Max-Age=0" in response.headers["set-cookie"]
    assert client.get("/auth/me").json() == {"detail": "Not logged in"}  # the browser dropped the cookie
    response = login(client)
    assert (response.status_code, response.json()) == (403, {"detail": "This account is blocked"})
    assert COOKIE_NAME not in response.cookies

    # the name stays taken
    fresh = TestClient(app, headers={"X-Requested-With": "codekeys"})
    assert (
        fresh.post(
            "/auth/register", json={"username": "ada", "email": "new@example.com", "password": PASSWORD}
        ).status_code
        == 409
    )

    users = {u["username"]: u for u in boss.get("/admin/users").json()["users"]}
    assert users["ada"]["is_blocked"] is True and users["boss"]["is_blocked"] is False

    assert boss.post(f"/admin/users/{ada_id(db)}/unblock").status_code == 204
    assert login(client).status_code == 200
    assert client.get("/progress").status_code == 200


def test_a_wrong_password_does_not_reveal_a_block(client: TestClient, db: Session, boss: TestClient):
    register(client)
    boss.post(f"/admin/users/{ada_id(db)}/block")
    client.cookies.clear()
    response = client.post("/auth/login", json={"login": "ada", "password": "wrong-password"})
    assert (response.status_code, response.json()["detail"]) == (401, "Wrong username or password")


def test_feedback_from_a_blocked_account_is_kept_as_a_guest_message(client: TestClient, db: Session, boss: TestClient):
    register(client)
    boss.post(f"/admin/users/{ada_id(db)}/block")
    assert client.post("/feedback", json={"message": "let me back in"}).status_code == 204
    assert db.scalar(select(Feedback.user_id)) is None


# --- delete


def test_delete_removes_the_account_and_its_attempts_but_keeps_feedback(
    client: TestClient,
    db: Session,
    boss: TestClient,
    langs,  # noqa: F811
):
    register(client)
    user_id = ada_id(db)
    add_test(db, db.get(User, user_id), langs["git"], wpm=40)
    db.commit()
    assert client.post("/feedback", json={"message": "nice site"}).status_code == 204

    assert boss.delete(f"/admin/users/{user_id}").status_code == 204
    assert db.get(User, user_id) is None
    assert db.scalar(select(func.count()).select_from(Attempt).where(Attempt.user_id == user_id)) == 0
    [item] = boss.get("/admin/feedback").json()
    assert (item["message"], item["username"], item["from_deleted_user"]) == ("nice site", None, True)
    assert client.get("/progress").status_code == 401  # the old cookie points to nobody
    assert boss.delete(f"/admin/users/{user_id}").status_code == 404


def test_a_guest_message_is_not_marked_as_from_a_deleted_user(client: TestClient, db: Session, boss: TestClient):
    client.post("/feedback", json={"message": "from a guest"})
    assert boss.get("/admin/feedback").json()[0]["from_deleted_user"] is False


# --- who may do it


@pytest.mark.parametrize("action", ["block", "unblock", "delete"])
def test_admins_cannot_be_blocked_or_deleted_not_even_themselves(
    client: TestClient, db: Session, boss: TestClient, action: str
):
    register(client, "root")
    make_admin(db, "root")
    for name in ("boss", "root"):  # self, then another admin
        target = db.scalar(select(User.id).where(User.username == name))
        response = (
            boss.delete(f"/admin/users/{target}")
            if action == "delete"
            else boss.post(f"/admin/users/{target}/{action}")
        )
        assert (response.status_code, response.json()["detail"]) == (403, "Admins cannot be blocked or deleted")
    assert db.scalar(select(func.count()).select_from(User).where(User.is_blocked)) == 0


@pytest.mark.parametrize(("method", "suffix"), [("POST", "/block"), ("POST", "/unblock"), ("DELETE", "")])
def test_only_admins_moderate(client: TestClient, db: Session, method: str, suffix: str):
    register(client)
    target = make_user(db, "victim")
    db.commit()
    url = f"/admin/users/{target.id}{suffix}"
    assert client.request(method, url).status_code == 403  # a normal user
    client.cookies.clear()
    assert client.request(method, url).status_code == 401  # a guest
    db.refresh(target)
    assert target.is_blocked is False


@pytest.mark.parametrize(("method", "suffix"), [("POST", "/block"), ("POST", "/unblock"), ("DELETE", "")])
def test_moderation_needs_the_csrf_header_and_is_never_cached(
    client: TestClient, db: Session, boss: TestClient, method: str, suffix: str
):
    register(client)
    url = f"/admin/users/{ada_id(db)}{suffix}"
    assert boss.request(method, url, headers={"X-Requested-With": ""}).status_code == 403
    response = boss.request(method, url)
    assert response.status_code == 204
    assert response.headers["cache-control"] == "no-store"
