import time
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Attempt, Language
from app.routers import typing_test
from app.routers.typing_test import start_limiter
from app.security import COOKIE_NAME, create_token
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
    # consistent numbers for a 60 s test: raw 42 WPM = 210 keystrokes, 2 errors -> 99.0% accuracy
    return {"token": token, "wpm": 40, "raw_wpm": 42, "accuracy": 99.0, "errors": 2, "missed_keys": {"m": 2}, **over}


def run_ticket(client: TestClient, seconds: int = 60) -> str:
    """Get a test, then start it as the logged-in user: returns the run ticket."""
    items_ticket = client.get(f"/languages/git/test?seconds={seconds}").json()["token"]
    response = client.post("/tests/start", json={"token": items_ticket})
    assert response.status_code == 200, response.text
    return response.json()["token"]


@pytest.fixture(autouse=True)
def _reset_start_limit() -> None:
    start_limiter.reset()


def test_get_hands_out_single_line_items_from_levels_2_and_3(client: TestClient, content, member):
    body = client.get("/languages/git/test?seconds=30").json()
    assert body["duration_ms"] == 30_000
    assert sorted(body["items"]) == sorted(LINES[:8] + LINES[2:])
    assert body["token"]


def test_get_validates_language_and_duration(client: TestClient, content, member):
    assert client.get("/languages/cobol/test").status_code == 404
    assert client.get("/languages/git/test?seconds=45").status_code == 422


def test_save_a_test_after_its_time(client: TestClient, db: Session, content, user, monkeypatch):
    token = run_ticket(client)
    later(monkeypatch, 61)
    response = client.post("/tests/attempts", json=result(token))
    assert response.status_code == 201, response.text
    attempt = db.scalar(select(Attempt))
    assert (attempt.mode, attempt.duration_ms, attempt.lesson_id, attempt.verified) == ("test", 60_000, None, True)
    assert attempt.ticket_id


def test_a_run_can_be_saved_only_once(client: TestClient, content, user, monkeypatch):
    token = run_ticket(client)
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(token)).status_code == 201
    second = client.post("/tests/attempts", json=result(token))
    assert (second.status_code, second.json()["detail"]) == (409, "This test was already saved")


def test_a_run_ticket_belongs_to_one_user(client: TestClient, content, user, monkeypatch):
    token = run_ticket(client)
    client.post("/auth/logout")
    body = {"username": "bob", "email": "bob@example.com", "password": "correct horse"}
    client.post("/auth/register", json=body)
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(token)).json()["detail"] == "Invalid or expired test ticket"


def test_the_items_ticket_alone_cannot_save(client: TestClient, content, user, monkeypatch):
    items_ticket = client.get("/languages/git/test").json()["token"]
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(items_ticket)).status_code == 422


def test_a_test_cannot_be_submitted_early(client: TestClient, content, user, monkeypatch):
    token = run_ticket(client)
    later(monkeypatch, 20)
    detail = client.post("/tests/attempts", json=result(token)).json()["detail"]
    assert detail == "Test submitted before its time was up"


def test_wpm_cannot_exceed_the_text_handed_out(client: TestClient, content, user, monkeypatch):
    # 16 items x 21 chars (+ Enter) = 352 chars; in 60 s that allows at most ~70 WPM
    token = run_ticket(client)
    later(monkeypatch, 61)
    response = client.post("/tests/attempts", json=result(token, wpm=80, raw_wpm=80, errors=0, accuracy=100))
    assert response.json()["detail"] == "WPM is higher than the text handed out allows"


@pytest.mark.parametrize(
    ("over", "detail"),
    [
        ({"raw_wpm": 30}, "Raw WPM cannot be lower than WPM"),
        ({"accuracy": 100}, "Accuracy does not match the errors and keystrokes"),  # 2 errors cannot be 100%
        ({"errors": 0, "accuracy": 90}, "Accuracy does not match the errors and keystrokes"),
        ({"errors": 500, "accuracy": 0}, "More errors than keystrokes"),
    ],
)
def test_inconsistent_numbers_are_rejected(client: TestClient, content, user, monkeypatch, over: dict, detail: str):
    token = run_ticket(client)
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(token, **over)).json()["detail"] == detail


@pytest.mark.parametrize("over", [{"token": "forged"}, {"wpm": 251}, {"accuracy": 101}, {"raw_wpm": 1001}])
def test_bad_results_are_rejected(client: TestClient, content, user, monkeypatch, over: dict):
    token = run_ticket(client, seconds=30)
    later(monkeypatch, 31)
    assert client.post("/tests/attempts", json={**result(token), **over}).status_code == 422


def test_login_and_items_tokens_are_not_run_tickets(client: TestClient, content, user, monkeypatch):
    later(monkeypatch, 61)
    assert client.post("/tests/attempts", json=result(create_token(1))).status_code == 422
    assert client.post("/tests/start", json={"token": create_token(1)}).status_code == 422


def test_guests_cannot_get_start_or_save_a_test(client: TestClient, content, member):
    token = client.get("/languages/git/test").json()["token"]  # fetched while logged in
    client.cookies.clear()
    assert client.get("/languages/git/test").status_code == 401
    assert client.post("/tests/start", json={"token": token}).status_code == 401
    assert client.post("/tests/attempts", json=result(token)).status_code == 401


def test_starting_tests_is_rate_limited(client: TestClient, content, user):
    token = client.get("/languages/git/test").json()["token"]
    for _ in range(30):
        client.post("/tests/start", json={"token": token})
    assert client.post("/tests/start", json={"token": token}).status_code == 429


def test_content_changed_during_the_test(client: TestClient, db: Session, content, user, monkeypatch):
    token = run_ticket(client)
    db.delete(db.scalar(select(Language)))  # re-seed removed the language
    db.flush()
    later(monkeypatch, 61)
    response = client.post("/tests/attempts", json=result(token))
    assert (response.status_code, response.json()["detail"]) == (422, "This test has expired: start a new one")


def test_a_language_without_test_items_is_404(client: TestClient, db: Session, member):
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


def test_a_run_ticket_is_not_a_login_session(client: TestClient, content, user):
    token = run_ticket(client)
    client.cookies.clear()
    client.cookies.set(COOKIE_NAME, token)
    assert client.get("/auth/me").status_code == 401
