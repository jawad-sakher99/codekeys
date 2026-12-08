from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import Attempt, Language, User
from app.security import COOKIE_NAME, create_token, hash_password

T0 = datetime(2026, 12, 1, tzinfo=UTC)
HASH = hash_password("not-used-in-this-test")  # bcrypt is slow: hash once

pytestmark = pytest.mark.usefixtures("member")


@pytest.fixture
def langs(db: Session) -> dict[str, int]:
    db.add_all([Language(slug="git", name="Git", position=1), Language(slug="sql", name="SQL", position=2)])
    db.flush()
    return dict(db.execute(select(Language.slug, Language.id)).all())


def make_user(db: Session, name: str) -> User:
    user = User(username=name, email=f"{name}@example.com", password_hash=HASH)
    db.add(user)
    db.flush()
    return user


def add_test(db: Session, user: User, language_id: int, wpm: int, accuracy: float = 95, minutes: int = 0, **over):
    db.add(
        Attempt(
            **{
                "user_id": user.id,
                "language_id": language_id,
                "mode": "test",
                "wpm": wpm,
                "accuracy": accuracy,
                "duration_ms": 60_000,
                "verified": True,
                "created_at": T0 + timedelta(minutes=minutes),
                **over,
            }
        )
    )


def test_one_row_per_user_ranked_by_best_wpm(client: TestClient, db: Session, langs):
    git = langs["git"]
    ada, bob, cyd = (make_user(db, n) for n in ("ada", "bob", "cyd"))
    add_test(db, ada, git, 50)
    add_test(db, ada, git, 70)  # ada's best
    add_test(db, bob, git, 60)
    add_test(db, cyd, git, 60, minutes=-5)  # same score as bob: same rank, earlier result listed first
    db.flush()
    body = client.get("/leaderboard/git").json()
    assert [(r["rank"], r["username"], r["wpm"]) for r in body["entries"]] == [
        (1, "ada", 70),
        (2, "cyd", 60),
        (2, "bob", 60),
    ]
    assert body["you"] is None  # guest
    assert "email" not in str(body)


def test_only_qualifying_results_count(client: TestClient, db: Session, langs):
    git, sql = langs["git"], langs["sql"]
    ada = make_user(db, "ada")
    add_test(db, ada, git, 40)
    for over in (
        {"accuracy": 89.9},  # under 90%
        {"duration_ms": 30_000},  # 30 s tests do not rank
        {"verified": False},  # imported / unchecked
        {"mode": "lesson"},  # lessons do not rank
    ):
        add_test(db, ada, git, 200, **over)
    add_test(db, ada, sql, 120)  # another language
    db.flush()
    assert [r["wpm"] for r in client.get("/leaderboard/git").json()["entries"]] == [40]


def test_top_20_and_your_rank_with_many_attempts(client: TestClient, db: Session, langs):
    git = langs["git"]
    users = [make_user(db, f"user{i:02}") for i in range(30)]
    for i, user in enumerate(users):
        for k in range(5):  # 150 attempts; best per user is 100 - i
            add_test(db, user, git, 100 - i - 3 * k, minutes=k)
    db.flush()
    client.cookies.set(COOKIE_NAME, create_token(users[24].id))
    body = client.get("/leaderboard/git").json()
    assert len(body["entries"]) == 20
    assert [r["wpm"] for r in body["entries"]] == list(range(100, 80, -1))
    assert len({r["username"] for r in body["entries"]}) == 20
    assert body["you"] == {
        "rank": 25,
        "username": "user24",
        "wpm": 76,
        "accuracy": 95.0,
        "created_at": "2026-12-01T00:00:00Z",
    }


def test_unknown_language_is_404(client: TestClient, langs):
    assert client.get("/leaderboard/cobol").status_code == 404


def test_the_query_can_use_the_partial_index(db: Session, langs):
    """Filters are SQL literals (not $1 parameters), so even a prepared, generic plan matches the index's WHERE."""
    from app.routers.leaderboard import best_per_user

    query = best_per_user(langs["git"])
    sql = str(query.compile(dialect=db.get_bind().dialect))
    assert "attempts.mode = 'test'" in sql
    assert "attempts.duration_ms = 60000" in sql
    assert "attempts.accuracy >= 90" in sql
    db.execute(text("SET LOCAL enable_seqscan = off"))  # tiny test table: make the planner show its options
    compiled = query.compile(dialect=db.get_bind().dialect, compile_kwargs={"literal_binds": True})
    plan = " ".join(db.scalars(text(f"EXPLAIN {compiled}")))
    assert "ix_attempts_leaderboard" in plan
