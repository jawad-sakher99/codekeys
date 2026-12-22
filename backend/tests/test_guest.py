"""Guest mode: Git is free, every other language answers 401, and nothing a guest does reaches the leaderboard."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.guest import FREE_LANGUAGE
from app.models import Attempt, Lesson, User
from app.security import COOKIE_NAME, create_token, guest_limiter
from app.seed.schema import LanguageIn, load_content
from app.seed.seed import seed

LOCKED = ["terminal", "sql", "python", "cpp"]


def language(slug: str, position: int) -> LanguageIn:
    items = [{"text": f"{slug} line {i}", "explanation": "Explains this line."} for i in range(8)]
    lessons = [{"level": 2, "key": f"{slug}-{n}", "title": f"{slug} {n}", "items": items} for n in (1, 2)]
    return LanguageIn.model_validate({"slug": slug, "name": slug, "position": position, "lessons": lessons})


@pytest.fixture
def ids(db: Session) -> dict[str, int]:
    """Lesson ids by key, for Git and the four locked languages."""
    seed(db, [language(slug, i) for i, slug in enumerate(["git", *LOCKED], start=1)])
    return dict(db.execute(select(Lesson.key, Lesson.id)).all())


def test_the_free_language_exists_in_the_real_content():
    # a renamed slug would silently leave guests with nothing to open
    assert FREE_LANGUAGE in [language.slug for language in load_content()]


def test_guests_see_every_language_name(client: TestClient, ids):
    assert [lang["slug"] for lang in client.get("/languages").json()] == ["git", *LOCKED]


def test_guests_get_git_lessons_with_items(client: TestClient, ids):
    assert len(client.get("/languages/git/lessons").json()) == 2
    for key in ("git-1", "git-2"):
        assert len(client.get(f"/lessons/{ids[key]}").json()["items"]) == 8
    assert client.get("/languages/git/test?seconds=30").json()["items"]


@pytest.mark.parametrize("slug", LOCKED)
def test_guests_get_401_for_every_other_language(client: TestClient, ids, slug: str):
    for path in (f"/languages/{slug}/lessons", f"/languages/{slug}/test", f"/lessons/{ids[f'{slug}-1']}"):
        response = client.get(path)
        assert (response.status_code, response.json()) == (401, {"detail": "Not logged in"}), path


@pytest.mark.parametrize("slug", LOCKED)
def test_members_get_every_language(client: TestClient, ids, member: User, slug: str):
    for path in (f"/languages/{slug}/lessons", f"/languages/{slug}/test", f"/lessons/{ids[f'{slug}-1']}"):
        assert client.get(path).status_code == 200, path


def test_the_leaderboard_is_public(client: TestClient, ids):
    for slug in ("git", "sql"):
        assert client.get(f"/leaderboard/{slug}").json() == {"language": slug, "entries": [], "you": None}


def test_imported_guest_progress_only_gives_git_stars(client: TestClient, db: Session, ids, member: User):
    best = {"stars": 3, "bestWpm": 200, "bestAccuracy": 100}
    response = client.post("/progress/import", json={"git-1": best, "sql-1": best})
    assert response.json() == {"git-1": best}  # the SQL key is ignored
    assert [a.verified for a in db.scalars(select(Attempt))] == [False]
    assert client.get("/leaderboard/git").json()["entries"] == []
    stats = client.get("/stats").json()
    assert (stats["languages"][0]["lessons_passed"], stats["languages"][0]["best_wpm"]) == (1, None)
    assert (stats["history"], stats["streak_days"]) == ([], 0)


def test_a_blocked_account_does_not_become_a_guest(client: TestClient, db: Session, ids, member: User):
    member.is_blocked = True
    db.commit()
    response = client.get("/languages/git/lessons")
    assert (response.status_code, response.json()["detail"]) == (401, "This account is blocked")


def test_an_expired_member_session_is_401_not_guest_data(client: TestClient, ids):
    # the frontend sends X-Member while it shows someone as logged in
    for path in ("/languages", "/languages/git/lessons", "/leaderboard/git"):
        assert client.get(path, headers={"X-Member": "1"}).status_code == 401, path


def test_guests_are_rate_limited_but_members_are_not(client: TestClient, db: Session, ids, monkeypatch):
    monkeypatch.setattr(guest_limiter, "limit", 3)
    paths = ["/languages", "/languages/git/lessons", "/leaderboard/git"]
    assert [client.get(p).status_code for p in paths] == [200, 200, 200]  # one budget for all guest routes
    for path in (*paths, "/languages/git/test", f"/lessons/{ids['git-1']}"):
        blocked = client.get(path)
        assert blocked.status_code == 429, path
        assert int(blocked.headers["Retry-After"]) > 0
    user = User(username="ada", email="ada@example.com", password_hash="unused")
    db.add(user)
    db.commit()
    client.cookies.set(COOKIE_NAME, create_token(user.id))
    assert client.get("/languages").status_code == 200
