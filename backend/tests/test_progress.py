import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Attempt, Lesson
from app.routers.progress import stars_for, typed_char_range
from app.scripts.make_admin import make_admin
from app.seed.schema import LanguageIn
from app.seed.seed import seed

# 8 items of 10 chars each = 80 typed chars; at 60 s that is exactly 16 WPM
ITEMS = [{"text": f"git log -{i}", "explanation": "Shows the last commits."} for i in range(8)]


@pytest.fixture
def lessons(db: Session) -> dict[str, int]:
    seed(
        db,
        [
            LanguageIn.model_validate(
                {
                    "slug": "git",
                    "name": "Git",
                    "position": 1,
                    "lessons": [
                        {"level": 1, "key": f"git-{n}", "title": f"Lesson {n}", "items": ITEMS} for n in (1, 2, 3)
                    ],
                }
            )
        ],
    )
    return dict(db.execute(select(Lesson.key, Lesson.id)).all())


@pytest.fixture
def user(client: TestClient) -> None:
    body = {"username": "ada", "email": "ada@example.com", "password": "correct horse"}
    assert client.post("/auth/register", json=body).status_code == 201


def run(lesson_id: int, **over) -> dict:
    return {
        "lesson_id": lesson_id,
        "wpm": 16,
        "raw_wpm": 17,
        "accuracy": 96.5,
        "errors": 3,
        "duration_ms": 60_000,
        "missed_keys": {"g": 2, "-": 1},
        **over,
    }


def test_typed_char_range_excludes_auto_indent():
    assert typed_char_range(["ab"]) == (2, 2)
    # "if x:\n    y" is 11 chars; the 4 spaces are filled in by auto-indent
    assert typed_char_range(["if x:\n    y", "z"]) == (8, 12)


@pytest.mark.parametrize(("acc", "stars"), [(100, 3), (98, 3), (97.9, 2), (95, 2), (90, 1), (89.9, 0)])
def test_stars_match_the_frontend_rule(acc: float, stars: int):
    assert stars_for(acc) == stars


def test_save_an_attempt_returns_stars_and_progress(client: TestClient, db: Session, lessons, user):
    response = client.post("/attempts", json=run(lessons["git-1"]))
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["stars"] == 2
    assert body["progress"] == {"git-1": {"stars": 2, "bestWpm": 16, "bestAccuracy": 96.5}}
    attempt = db.scalar(select(Attempt))
    assert (attempt.verified, attempt.missed_keys, attempt.mode) == (True, {"g": 2, "-": 1}, "lesson")


def test_progress_keeps_the_best_wpm_and_accuracy(client: TestClient, lessons, user):
    client.post("/attempts", json=run(lessons["git-1"], wpm=16, accuracy=99))
    client.post("/attempts", json=run(lessons["git-1"], wpm=24, raw_wpm=25, duration_ms=40_000, accuracy=91))
    assert client.get("/progress").json() == {"git-1": {"stars": 3, "bestWpm": 24, "bestAccuracy": 99}}


def test_attempts_need_login(client: TestClient, lessons):
    assert client.post("/attempts", json=run(lessons["git-1"])).status_code == 401
    assert client.get("/progress").status_code == 401


def test_a_locked_lesson_cannot_be_saved_until_the_previous_one_passes(client: TestClient, lessons, user):
    assert client.post("/attempts", json=run(lessons["git-2"])).json()["detail"] == "Lesson is locked"
    client.post("/attempts", json=run(lessons["git-1"], accuracy=85))  # a fail does not unlock
    assert client.post("/attempts", json=run(lessons["git-2"])).status_code == 403
    client.post("/attempts", json=run(lessons["git-1"]))
    assert client.post("/attempts", json=run(lessons["git-2"])).status_code == 201


def test_an_admin_can_save_any_lesson(client: TestClient, db: Session, lessons, user):
    assert client.post("/attempts", json=run(lessons["git-3"])).status_code == 403
    make_admin(db, "ada")
    assert client.post("/attempts", json=run(lessons["git-3"])).status_code == 201  # two lessons ahead, nothing passed


@pytest.mark.parametrize(
    "over",
    [
        {"wpm": 30},  # 80 chars in 60 s is 16 WPM, not 30
        {"wpm": 14},
        {"wpm": 251, "raw_wpm": 260},  # over the cap
        {"duration_ms": 1000, "wpm": 960},  # 80 chars in 1 s: impossible
        {"raw_wpm": 1001},
        {"accuracy": 100.5},
        {"accuracy": -1},
        {"duration_ms": 0},
        {"missed_keys": {"too-long": 1}},
    ],
)
def test_implausible_attempts_are_rejected(client: TestClient, db: Session, lessons, user, over: dict):
    assert client.post("/attempts", json=run(lessons["git-1"], **over)).status_code == 422
    assert db.scalar(select(Attempt)) is None


def test_unknown_lesson_is_404(client: TestClient, lessons, user):
    assert client.post("/attempts", json=run(999_999)).status_code == 404


def test_import_guest_progress_keeps_the_best_and_is_never_verified(client: TestClient, db: Session, lessons, user):
    client.post("/attempts", json=run(lessons["git-1"], accuracy=99))
    guest = {
        "git-1": {"stars": 1, "bestWpm": 10, "bestAccuracy": 91},  # worse than the account: skipped
        "git-2": {"stars": 3, "bestWpm": 40, "bestAccuracy": 96},  # stars come from the accuracy, not the browser
        "gone-lesson": {"stars": 3, "bestWpm": 50, "bestAccuracy": 100},  # no such lesson: ignored
    }
    response = client.post("/progress/import", json=guest)
    assert response.status_code == 200
    assert response.json() == {
        "git-1": {"stars": 3, "bestWpm": 16, "bestAccuracy": 99},
        "git-2": {"stars": 2, "bestWpm": 40, "bestAccuracy": 96},
    }
    imported = db.scalars(select(Attempt).where(Attempt.lesson_id == lessons["git-2"])).one()
    assert imported.verified is False
    assert len(db.scalars(select(Attempt)).all()) == 2
    # the imported pass unlocks the next lesson
    assert client.post("/attempts", json=run(lessons["git-3"])).status_code == 201


def test_import_mixes_the_best_of_both_sides(client: TestClient, lessons, user):
    client.post("/attempts", json=run(lessons["git-1"], accuracy=99))  # 16 WPM
    guest = {"git-1": {"bestWpm": 40, "bestAccuracy": 91}}
    assert client.post("/progress/import", json=guest).json() == {
        "git-1": {"stars": 3, "bestWpm": 40, "bestAccuracy": 99}
    }


def test_import_cannot_open_lessons_out_of_order(client: TestClient, lessons, user):
    # git-1 not passed: importing git-2 and git-3 would skip the lock, so they are ignored
    guest = {key: {"bestWpm": 40, "bestAccuracy": 100} for key in ("git-2", "git-3")}
    assert client.post("/progress/import", json=guest).json() == {}
    assert client.post("/attempts", json=run(lessons["git-3"])).status_code == 403
    # with git-1 failed (85%) in the same import, git-2 stays locked too
    guest["git-1"] = {"bestWpm": 40, "bestAccuracy": 85}
    assert set(client.post("/progress/import", json=guest).json()) == {"git-1"}


@pytest.mark.parametrize("over", [{"bestWpm": 251}, {"bestWpm": -1}, {"bestAccuracy": 100.1}, {"bestAccuracy": None}])
def test_import_rejects_impossible_values(client: TestClient, db: Session, lessons, user, over: dict):
    bad = {"git-1": {"bestWpm": 40, "bestAccuracy": 95, **over}}
    assert client.post("/progress/import", json=bad).status_code == 422
    assert db.scalar(select(Attempt)) is None


def test_stats_use_verified_attempts_only(client: TestClient, db: Session, lessons, user):
    client.post("/attempts", json=run(lessons["git-1"], missed_keys={"g": 2, "-": 1}))
    client.post(
        "/attempts",
        json=run(lessons["git-2"], wpm=24, raw_wpm=25, duration_ms=40_000, accuracy=99, missed_keys={"g": 1, "l": 4}),
    )
    # an imported guest result (unverified): counts as passed, never in the numbers
    git3 = db.get(Lesson, lessons["git-3"])
    user_id = db.scalar(select(Attempt.user_id).limit(1))
    db.add(
        Attempt(
            user_id=user_id,
            lesson_id=git3.id,
            language_id=git3.language_id,
            mode="lesson",
            wpm=200,
            accuracy=100,
            verified=False,
        )
    )
    db.commit()

    stats = client.get("/stats").json()
    assert stats["languages"] == [
        {
            "slug": "git",
            "name": "Git",
            "lesson_count": 3,
            "lessons_passed": 3,
            "best_wpm": 24,
            "tests_taken": 0,
            "best_test_wpm": None,
        }
    ]
    assert [(p["wpm"], p["accuracy"], p["mode"]) for p in stats["history"]] == [
        (16, 96.5, "lesson"),
        (24, 99, "lesson"),
    ]
    assert stats["missed_keys"] == [["l", 4], ["g", 3], ["-", 1]]


def test_stats_empty_state_and_login_required(client: TestClient, lessons, user):
    stats = client.get("/stats").json()
    assert stats["history"] == [] and stats["missed_keys"] == []
    assert stats["languages"][0]["best_wpm"] is None
    client.post("/auth/logout")
    assert client.get("/stats").status_code == 401


def test_streak_length_counts_consecutive_days_ending_today_or_yesterday():
    from datetime import date

    from app.routers.progress import streak_length

    d = date(2026, 12, 10)
    assert streak_length(set(), d) == 0
    assert streak_length({d}, d) == 1
    assert streak_length({date(2026, 12, 9), date(2026, 12, 8), date(2026, 12, 6)}, d) == 2  # yesterday still counts
    assert streak_length({d, date(2026, 12, 9), date(2026, 12, 7)}, d) == 2  # a gap ends it
    assert streak_length({date(2026, 12, 8)}, d) == 0  # two days ago: broken


def test_stats_best_60s_test_and_streak_in_the_users_time_zone(client: TestClient, db: Session, lessons, user):
    from datetime import UTC, datetime, timedelta

    git1 = db.get(Lesson, lessons["git-1"])
    user_id = db.scalar(select(Attempt.user_id).limit(1)) or user_id_of(db)

    def attempt(created_at: datetime, mode: str, wpm: int, duration_ms: int | None):
        db.add(
            Attempt(
                user_id=user_id,
                lesson_id=None if mode == "test" else git1.id,
                language_id=git1.language_id,
                mode=mode,
                wpm=wpm,
                accuracy=99,
                duration_ms=duration_ms,
                verified=True,
                created_at=created_at,
            )
        )

    now = datetime.now(UTC)
    attempt(now, "test", 55, 60_000)
    attempt(now, "test", 70, 30_000)  # a 30 s test never counts as the 60 s best
    attempt(now - timedelta(days=1), "test", 61, 60_000)
    attempt(now - timedelta(days=2), "lesson", 30, 40_000)
    attempt(now - timedelta(days=4), "lesson", 30, 40_000)  # gap: not part of the streak
    db.commit()

    stats = client.get("/stats").json()
    assert stats["languages"][0]["best_test_wpm"] == 61
    assert stats["streak_days"] == 3
    # far-east zone: still a valid streak, computed on that zone's calendar days
    assert client.get("/stats", params={"tz": "Pacific/Kiritimati"}).json()["streak_days"] >= 1
    assert client.get("/stats", params={"tz": "Not/AZone"}).status_code == 422


def user_id_of(db: Session) -> int:
    from app.models import User

    return db.scalars(select(User.id)).first()
