from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.scripts.make_admin import main, make_admin


def register(client: TestClient, username: str = "ada") -> None:
    body = {"username": username, "email": f"{username}@example.com", "password": "correct horse"}
    assert client.post("/auth/register", json=body).status_code == 201


def test_new_users_are_not_admins(client: TestClient):
    register(client)
    assert client.get("/auth/me").json()["is_admin"] is False


def test_make_admin_grants_the_role(client: TestClient, db: Session):
    register(client)
    assert make_admin(db, " ADA ") is True  # same normalization as logins
    assert client.get("/auth/me").json()["is_admin"] is True


def test_make_admin_unknown_user(db: Session):
    assert make_admin(db, "nobody") is False


def test_script_needs_exactly_one_username(capsys):
    assert main([]) == 2
    assert "usage" in capsys.readouterr().err


def admin(client: TestClient, db: Session) -> None:
    register(client, "boss")
    make_admin(db, "boss")


def test_anyone_reads_the_bio_empty_at_first(client: TestClient):
    assert client.get("/about").json() == {"bio": ""}


def test_admin_edits_the_bio(client: TestClient, db: Session):
    admin(client, db)
    bio = "  مرحبا\n<b>not html</b>\nline 3  "
    assert client.put("/about", json={"bio": bio}).json() == {"bio": bio.strip()}
    assert client.put("/about", json={"bio": "second"}).status_code == 200  # updates the same row
    client.cookies.clear()
    assert client.get("/about").json() == {"bio": "second"}


def test_bio_has_a_length_limit(client: TestClient, db: Session):
    admin(client, db)
    assert client.put("/about", json={"bio": "x" * 4001}).status_code == 422
    assert client.put("/about", json={"bio": "a\u0000b"}).status_code == 422


def test_guest_and_normal_user_cannot_edit_the_bio(client: TestClient):
    assert client.put("/about", json={"bio": "hacked"}).status_code == 401  # guest: not logged in
    register(client)
    assert client.put("/about", json={"bio": "hacked"}).status_code == 403  # normal user
    assert client.get("/about").json() == {"bio": ""}
