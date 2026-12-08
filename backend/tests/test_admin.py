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
