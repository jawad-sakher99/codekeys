import time
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Attempt
from app.routers import typing_test
from app.security import create_token
from app.seed.schema import LanguageIn
from app.seed.seed import seed

LINES = [f"git commit -m 'fix {i}'" for i in range(10)]  # 20 chars each


@pytest.fixture
def content(db: Session) -> None:
    lesson = lambda n, level, items: {  # noqa: E731
        "level": level,
        "key": f"git-{n}",
        "title": f"L{n}",
        "items": [{"text": t, "explanation": "Explains this line."} for t in items],
    }
    seed(
        db,
        [
            LanguageIn.model_validate(
                {
                    "slug": "git",
                    "name": "Git",
                    "position": 1,
                    "lessons": [
                        lesson(1, 1, [f"-{c}" for c in "abcdefgh"]),  # level 1: never in a test
                        lesson(2, 2, LINES[:8]),
                        lesson(3, 3, LINES[2:] + ["if x:\n    y"]),  # multi-line: never in a test
                    ],
                }
            )
        ],
    )


@pytest.fixture
def user(client: TestClient) -> None:
    body = {"username": "ada", "email": "ada@example.com", "password": "correct horse"}
    assert client.post("/auth/register", json=body).status_code == 201


def later(monkeypatch, seconds: float) -> None:
    """Pretend `seconds` have passed on the server since the ticket was issued."""
    start = time.time()
    monkeypatch.setattr(typing_test, "time", SimpleNamespace(time=lambda: start + seconds))


def result(token: str, **over) -> dict:
    return {"token": token, "wpm": 40, "raw_wpm": 42, "accuracy": 97.0, "errors": 2, "missed_keys": {"m": 2}, **over}


def test_start_hands_out_single_line_items_from_levels_2_and_3(client: TestClient, content):
    body = client.get("/languages/git/test?seconds=30").json()
    assert body["duration_ms"] == 30_000
    assert sorted(body["items"]) == sorted(LINES[:8] + LINES[2:])
    assert body["token"]


def test_start_validates_language_and_duration(client: TestClient, content):
    assert client.get("/languages/cobol/test").status_code == 404
    assert client.get("/languages/git/test?seconds=45").status_code == 422


def test_save_a_test_after_its_time(client: TestClient, db: Session, content, user, monkeypatch):
    token = client.get("/languages/git/test?seconds=60").json()["token"]
    later(monkeypatch, 61)
    response = client.post("/tests/attempts", json=result(token))
    assert response.status_code == 201, response.text
    attempt = db.scalar(select(Attempt))
    assert (attempt.mode, attempt.duration_ms, attempt.lesson_id, attempt.verified) == ("test", 60_000, None, True)


def test_a_test_cannot_be_submitted_early(client: TestClient, content, user, monkeypatch):
    token = client.get("/languages/git/test?seconds=60").json()["token"]
    later(monkeypatch, 20)
    assert (
        client.post("/tests/attempts", json=result(token)).json()["detail"] == "Test submitted before its time was up"
    )


def test_wpm_cannot_exceed_the_text_handed_out(client: TestClient, content, user, monkeypatch):
    # 16 items x 21 chars = 336 chars; in 60 s that allows at most ~67 WPM
    token = client.get("/languages/git/test?seconds=60").json()["token"]
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(token, wpm=67, raw_wpm=70)).status_code == 201
    response = client.post("/tests/attempts", json=result(token, wpm=80, raw_wpm=80))
    assert response.json()["detail"] == "WPM is higher than the text handed out allows"


@pytest.mark.parametrize("over", [{"token": "forged"}, {"wpm": 251}, {"accuracy": 101}, {"raw_wpm": 1001}])
def test_bad_results_are_rejected(client: TestClient, content, user, monkeypatch, over: dict):
    token = client.get("/languages/git/test?seconds=30").json()["token"]
    later(monkeypatch, 31)
    assert client.post("/tests/attempts", json={**result(token), **over}).status_code == 422


def test_a_login_token_is_not_a_test_ticket(client: TestClient, content, user, monkeypatch):
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(create_token(1))).status_code == 422


def test_guests_can_take_a_test_but_not_save_it(client: TestClient, content, monkeypatch):
    token = client.get("/languages/git/test").json()["token"]
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(token)).status_code == 401


def test_a_language_without_test_items_is_404(client: TestClient, db: Session):
    seed(
        db,
        [
            LanguageIn.model_validate(
                {
                    "slug": "sym",
                    "name": "Symbols",
                    "position": 1,
                    "lessons": [
                        {
                            "level": 1,
                            "key": "sym-1",
                            "title": "S",
                            "items": [{"text": f"-{c}", "explanation": "A short flag."} for c in "abcdefgh"],
                        }
                    ],
                }
            )
        ],
    )
    assert client.get("/languages/sym/test").json()["detail"] == "No test items for this language"
