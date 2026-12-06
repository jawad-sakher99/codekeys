"""Timed test mode (30 s / 60 s): random single-line items from one language, no explanations, no pauses.

Unlike lessons, the server times a test: GET hands out a signed ticket with the issue time, and the result
is only accepted once that much time has really passed.
"""

import time

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from app.deps import DB, CurrentUser
from app.models import Attempt, Language, Lesson, LessonItem
from app.schemas import TestAttemptIn, TestOut
from app.security import create_test_token, read_test_token

router = APIRouter(tags=["test"])

DURATIONS = {30: 30_000, 60: 60_000}
# enough text for 250 WPM (1250 chars a minute) with short items
ITEM_COUNT = 120
# clock difference between the browser's first key and the server's ticket; the browser starts its timer later
CLOCK_SLACK_MS = 2000


@router.get("/languages/{slug}/test")
def start_test(slug: str, db: DB, seconds: int = 60) -> TestOut:
    if seconds not in DURATIONS:
        raise HTTPException(422, "seconds must be 30 or 60")
    language_id = db.scalar(select(Language.id).where(Language.slug == slug))
    if language_id is None:
        raise HTTPException(404, "Language not found")
    rows = db.execute(
        select(LessonItem.id, LessonItem.text)
        .join(Lesson)
        # single-line items from levels 2-3 (commands and full lines): symbols alone are too short for a test
        .where(Lesson.language_id == language_id, Lesson.level.in_([2, 3]), ~LessonItem.text.contains("\n"))
        .order_by(func.random())
        .limit(ITEM_COUNT)
    ).all()
    if not rows:
        raise HTTPException(404, "No test items for this language")
    duration_ms = DURATIONS[seconds]
    return TestOut(
        language=slug,
        duration_ms=duration_ms,
        items=[text for _, text in rows],
        token=create_test_token(language_id, [item_id for item_id, _ in rows], duration_ms),
    )


def check_test(body: TestAttemptIn, issued_at: float, duration_ms: int, texts: list[str], now: float) -> str | None:
    """Why this test result cannot be real, or None if it is plausible."""
    if (now - issued_at) * 1000 < duration_ms - CLOCK_SLACK_MS:
        return "Test submitted before its time was up"
    # the chars the WPM claims were typed must fit in the text handed out (+ one Enter between items)
    available = sum(len(t) for t in texts) + len(texts)
    claimed = (body.wpm - 0.5) * 5 * duration_ms / 60_000
    if claimed > available:
        return "WPM is higher than the text handed out allows"
    return None


@router.post("/tests/attempts", status_code=201)
def save_test(body: TestAttemptIn, user: CurrentUser, db: DB) -> dict[str, int]:
    # shortcut: a ticket can be submitted more than once (each result is still bounded by the same checks,
    # and the leaderboard keeps one best row per user); store used ticket ids if that ever matters
    ticket = read_test_token(body.token)
    if ticket is None:
        raise HTTPException(422, "Invalid or expired test ticket")
    texts = list(db.scalars(select(LessonItem.text).where(LessonItem.id.in_(ticket["items"]))))
    if (problem := check_test(body, ticket["iat"], ticket["dur"], texts, time.time())) is not None:
        raise HTTPException(422, problem)
    attempt = Attempt(
        user_id=user.id,
        lesson_id=None,
        language_id=ticket["lang"],
        mode="test",
        wpm=body.wpm,
        raw_wpm=body.raw_wpm,
        accuracy=body.accuracy,
        errors=body.errors,
        duration_ms=ticket["dur"],
        missed_keys=body.missed_keys,
        verified=True,
    )
    db.add(attempt)
    db.commit()
    return {"id": attempt.id}
