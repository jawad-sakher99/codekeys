from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import User
from app.routers.admin import USERS_PAGE_SIZE
from tests.test_admin import admin, register
from tests.test_progress import lessons, run  # noqa: F401 (lessons is a fixture)

FIELDS = {"id", "username", "created_at", "attempts", "last_activity", "is_admin", "is_blocked"}


def test_lists_users_newest_first_with_activity_and_nothing_secret(client: TestClient, db: Session, lessons):  # noqa: F811
    register(client)  # ada, two saved lessons
    assert client.post("/attempts", json=run(lessons["git-1"])).status_code == 201
    assert client.post("/attempts", json=run(lessons["git-1"])).status_code == 201
    client.cookies.clear()
    admin(client, db)  # boss, signed up last, no attempts

    body = client.get("/admin/users").json()
    assert (body["total"], body["page"], body["page_size"]) == (2, 1, USERS_PAGE_SIZE)
    boss, ada = body["users"]
    assert all(set(row) == FIELDS for row in body["users"])
    assert (boss["username"], boss["attempts"], boss["last_activity"], boss["is_admin"]) == ("boss", 0, None, True)
    assert (ada["username"], ada["attempts"], ada["is_admin"]) == ("ada", 2, False)
    assert ada["last_activity"] is not None
    text = client.get("/admin/users").text
    assert "$2b$" not in text and "password" not in text and "@example.com" not in text


def test_pages_of_50(client: TestClient, db: Session):
    db.add_all(User(username=f"u{n:03}", email=f"u{n}@x.io", password_hash="x") for n in range(USERS_PAGE_SIZE))
    db.commit()
    admin(client, db)  # the 51st
    first = client.get("/admin/users").json()
    second = client.get("/admin/users?page=2").json()
    assert first["total"] == second["total"] == USERS_PAGE_SIZE + 1
    assert len(first["users"]) == USERS_PAGE_SIZE
    assert len(second["users"]) == 1
    names = [u["username"] for u in first["users"] + second["users"]]
    assert len(set(names)) == USERS_PAGE_SIZE + 1  # no row on two pages
    assert client.get("/admin/users?page=0").status_code == 422


def test_read_only(client: TestClient, db: Session):
    admin(client, db)
    for method in ("POST", "PUT", "PATCH", "DELETE"):
        assert client.request(method, "/admin/users").status_code == 405
