"""Saving finished lessons and reading a user's progress.

The browser measures a run; the server never trusts those numbers blindly. See `check_attempt`.
"""

from fastapi import APIRouter, HTTPException
from sqlalchemy import Integer, func, select, true
from sqlalchemy.orm import Session, selectinload

from app.deps import DB, CurrentUser
from app.models import Attempt, Language, Lesson, User
from app.schemas import AttemptIn, AttemptOut, HistoryPoint, LanguageStats, ProgressIn, ProgressOut, StatsOut

router = APIRouter(tags=["progress"])

PASS_ACCURACY = 90  # same rule as the frontend (engine/metrics.ts)


def stars_for(accuracy: float) -> int:
    return 3 if accuracy >= 98 else 2 if accuracy >= 95 else 1 if accuracy >= PASS_ACCURACY else 0


def _wpm(chars: int, ms: int) -> int:
    # same formula as the frontend: 5 chars = 1 word; JS Math.round rounds .5 up
    return int(chars / 5 / (ms / 60000) + 0.5)


def typed_char_range(texts: list[str]) -> tuple[int, int]:
    """How many characters the user typed to finish these items: auto-indent fills the leading
    spaces of lines after the first for free, so the count lies between these two numbers."""
    total = sum(len(t) for t in texts)
    free = sum(len(line) - len(line.lstrip(" ")) for t in texts for line in t.split("\n")[1:])
    return total - free, total


def check_attempt(body: AttemptIn, texts: list[str]) -> str | None:
    """Why this attempt cannot be real, or None if it is plausible."""
    low, high = typed_char_range(texts)
    if not _wpm(low, body.duration_ms) - 1 <= body.wpm <= _wpm(high, body.duration_ms) + 1:
        return "WPM does not match the lesson length and duration"
    return None


def user_progress(db: Session, user: User) -> dict[str, ProgressOut]:
    rows = db.execute(
        select(Lesson.key, func.max(Attempt.wpm), func.max(Attempt.accuracy))
        .join(Attempt, Attempt.lesson_id == Lesson.id)
        .where(Attempt.user_id == user.id, Attempt.mode == "lesson")
        .group_by(Lesson.key)
    )
    return {key: ProgressOut(stars=stars_for(acc), bestWpm=wpm, bestAccuracy=acc) for key, wpm, acc in rows}


def _is_unlocked(db: Session, user: User, lesson: Lesson) -> bool:
    if user.is_admin:  # the site owner can open any lesson to check its content
        return True
    previous = db.scalar(
        select(Lesson.id)
        .where(Lesson.language_id == lesson.language_id, Lesson.position < lesson.position)
        .order_by(Lesson.position.desc())
        .limit(1)
    )
    if previous is None:
        return True
    return bool(
        db.scalar(
            select(Attempt.id)
            .where(Attempt.user_id == user.id, Attempt.lesson_id == previous, Attempt.accuracy >= PASS_ACCURACY)
            .limit(1)
        )
    )


@router.get("/progress")
def get_progress(user: CurrentUser, db: DB) -> dict[str, ProgressOut]:
    return user_progress(db, user)


@router.post("/attempts", status_code=201)
def save_attempt(body: AttemptIn, user: CurrentUser, db: DB) -> AttemptOut:
    lesson = db.scalar(select(Lesson).where(Lesson.id == body.lesson_id).options(selectinload(Lesson.items)))
    if lesson is None:
        raise HTTPException(404, "Lesson not found")
    if not _is_unlocked(db, user, lesson):
        raise HTTPException(403, "Lesson is locked")
    if (problem := check_attempt(body, [item.text for item in lesson.items])) is not None:
        raise HTTPException(422, problem)
    attempt = Attempt(
        user_id=user.id,
        lesson_id=lesson.id,
        language_id=lesson.language_id,
        mode="lesson",
        wpm=body.wpm,
        raw_wpm=body.raw_wpm,
        accuracy=body.accuracy,
        errors=body.errors,
        duration_ms=body.duration_ms,
        missed_keys=body.missed_keys,
        verified=True,  # passed the checks above: may rank on the leaderboard
    )
    db.add(attempt)
    db.commit()
    return AttemptOut(id=attempt.id, stars=stars_for(body.accuracy), progress=user_progress(db, user))


@router.post("/progress/import")
def import_guest_progress(body: dict[str, ProgressIn], user: CurrentUser, db: DB) -> dict[str, ProgressOut]:
    """Keep what a guest did before logging in. Only the best scores were kept in the browser, with no
    timing to check, so these rows unlock lessons but are never verified (never on the leaderboard)."""
    if len(body) > 1000:
        raise HTTPException(422, "Too many lessons")
    best = user_progress(db, user)
    passed = {key for key, p in best.items() if p.bestAccuracy >= PASS_ACCURACY}
    languages = select(Lesson.language_id).where(Lesson.key.in_(body))
    lessons = db.execute(
        select(Lesson.key, Lesson.id, Lesson.language_id)
        .where(Lesson.language_id.in_(languages))
        .order_by(Lesson.language_id, Lesson.position)
    ).all()
    previous: tuple[int, str] | None = None  # (language_id, key) of the lesson before
    for key, lesson_id, language_id in lessons:
        unlocked = previous is None or previous[0] != language_id or previous[1] in passed
        previous = (language_id, key)
        entry, have = body.get(key), best.get(key)
        # same unlock rule as POST /attempts: an import cannot open lessons the guest could not have reached
        if entry is None or not unlocked:
            continue
        if entry.bestAccuracy >= PASS_ACCURACY:
            passed.add(key)
        if have and have.bestAccuracy >= entry.bestAccuracy and have.bestWpm >= entry.bestWpm:
            continue  # the account already has a result at least as good
        db.add(
            Attempt(
                user_id=user.id,
                lesson_id=lesson_id,
                language_id=language_id,
                mode="lesson",
                wpm=entry.bestWpm,
                accuracy=entry.bestAccuracy,
                verified=False,
            )
        )
    db.commit()
    return user_progress(db, user)


@router.get("/stats")
def get_stats(user: CurrentUser, db: DB) -> StatsOut:
    """Progress page. Numbers (WPM, history, missed keys) use verified attempts only; "lessons passed"
    also counts imported guest results, because those unlock lessons too."""
    progress = user_progress(db, user)
    verified = (Attempt.user_id == user.id) & Attempt.verified
    per_language = {
        lang_id: (best, tests)
        for lang_id, best, tests in db.execute(
            select(
                Attempt.language_id,
                func.max(Attempt.wpm),
                func.count().filter(Attempt.mode == "test"),
            )
            .where(verified)
            .group_by(Attempt.language_id)
        )
    }
    lessons = db.execute(
        select(Language.id, Language.slug, Language.name, Lesson.key)
        .join(Lesson, isouter=True)
        .order_by(Language.position)
    ).all()
    languages: dict[int, LanguageStats] = {}
    for lang_id, slug, name, key in lessons:
        best, tests = per_language.get(lang_id, (None, 0))
        stats = languages.setdefault(
            lang_id,
            LanguageStats(slug=slug, name=name, lesson_count=0, lessons_passed=0, best_wpm=best, tests_taken=tests),
        )
        if key is not None:
            stats.lesson_count += 1
            if key in progress and progress[key].stars >= 1:
                stats.lessons_passed += 1

    recent = db.execute(
        select(Attempt.created_at, Language.slug, Attempt.mode, Attempt.wpm, Attempt.accuracy)
        .join(Language)
        .where(verified)
        .order_by(Attempt.created_at.desc(), Attempt.id.desc())
        .limit(50)
    ).all()
    history = [HistoryPoint(created_at=c, language=s, mode=m, wpm=w, accuracy=a) for c, s, m, w, a in reversed(recent)]

    # missed_keys is JSONB {"key": count}: expand every attempt's object into rows and add them up in SQL
    key_value = func.jsonb_each_text(Attempt.missed_keys).table_valued("key", "value")
    total = func.sum(key_value.c.value.cast(Integer))
    missed = db.execute(
        select(key_value.c.key, total)
        .select_from(Attempt)
        .join(key_value, true())
        .where(verified)
        .group_by(key_value.c.key)
        .order_by(total.desc(), key_value.c.key)
        .limit(10)
    ).all()
    return StatsOut(languages=list(languages.values()), history=history, missed_keys=[(k, n) for k, n in missed])
