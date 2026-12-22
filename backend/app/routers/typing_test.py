"""Timed test mode (30 s / 60 s): random single-line items from one language, no explanations, no pauses.

Unlike lessons, the server times a test, with two signed tickets:
1. GET /languages/{slug}/test hands out the items and an items ticket (guests: the free language only).
2. When a logged-in user starts typing, POST /tests/start swaps it for a run ticket: bound to the user,
   with the server's start time and a one-time id.
3. POST /tests/attempts accepts the result only with that run ticket, once, after the test time has really
   passed and before the ticket expires, and only if the numbers are consistent with each other.
"""

import time

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.deps import DB, CurrentUser
from app.guest import Visitor, require_language
from app.models import Attempt, Language, Lesson, LessonItem
from app.schemas import TestAttemptIn, TestOut
from app.security import RateLimiter, create_run_token, create_test_token, read_ticket

router = APIRouter(tags=["test"])

DURATIONS = {30: 30_000, 60: 60_000}
# enough text for 250 WPM (1250 chars a minute) with short items
ITEM_COUNT = 120
# the browser starts its clock on the same key that asks for the run ticket, so the server's start is a bit later
CLOCK_SLACK_MS = 1500
# starting a test: generous for people, a wall for scripts minting tickets
start_limiter = RateLimiter(limit=30, window=300)


class TicketIn(BaseModel):
    token: str = Field(max_length=4000)


@router.get("/languages/{slug}/test")
def get_test(slug: str, db: DB, user: Visitor, seconds: int = 60) -> TestOut:
    require_language(user, slug)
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


@router.post("/tests/start")
def start_run(body: TicketIn, user: CurrentUser) -> TicketIn:
    if (wait := start_limiter.hit(f"start:{user.id}")) is not None:
        raise HTTPException(
            429, "Too many tests started. Try again in a few minutes.", headers={"Retry-After": str(int(wait) + 1)}
        )
    ticket = read_ticket(body.token, "test")
    if ticket is None:
        raise HTTPException(422, "This test has expired: start a new one")
    return TicketIn(token=create_run_token(user.id, ticket))


def check_test(body: TestAttemptIn, started: float, duration_ms: int, texts: list[str], now: float) -> str | None:
    """Why this test result cannot be real, or None if it is plausible.

    shortcut: the browser still computes WPM/accuracy; these checks only bound them. If cheating on the
    leaderboard becomes a real problem, send the keystroke log and recompute the result on the server."""
    if (now - started) * 1000 < duration_ms - CLOCK_SLACK_MS:
        return "Test submitted before its time was up"
    minutes = duration_ms / 60_000
    # the chars the WPM claims were typed must fit in the text handed out (+ one Enter per item)
    if (body.wpm - 0.5) * 5 * minutes > sum(len(t) + 1 for t in texts):
        return "WPM is higher than the text handed out allows"
    # raw WPM counts every keystroke; WPM only the correct ones
    if body.raw_wpm < body.wpm:
        return "Raw WPM cannot be lower than WPM"
    # keystrokes implied by raw WPM (it was rounded, so a range), then the accuracy those errors allow
    low = max(1.0, (body.raw_wpm - 0.5) * 5 * minutes, float(body.errors))
    high = (body.raw_wpm + 0.5) * 5 * minutes
    if body.errors > high:
        return "More errors than keystrokes"
    if not 100 * (1 - body.errors / low) - 0.1 <= body.accuracy <= 100 * (1 - body.errors / high) + 0.1:
        return "Accuracy does not match the errors and keystrokes"
    return None


@router.post("/tests/attempts", status_code=201)
def save_test(body: TestAttemptIn, user: CurrentUser, db: DB) -> dict[str, int]:
    run = read_ticket(body.token, "run")
    if run is None or run["sub"] != str(user.id):
        raise HTTPException(422, "Invalid or expired test ticket")
    texts = list(db.scalars(select(LessonItem.text).where(LessonItem.id.in_(run["items"]))))
    # content was re-seeded during the test: the ticket no longer matches what is in the database
    if len(texts) != len(run["items"]) or db.get(Language, run["lang"]) is None:
        raise HTTPException(422, "This test has expired: start a new one")
    if (problem := check_test(body, run["started"], run["dur"], texts, time.time())) is not None:
        raise HTTPException(422, problem)
    attempt = Attempt(
        user_id=user.id,
        lesson_id=None,
        language_id=run["lang"],
        mode="test",
        wpm=body.wpm,
        raw_wpm=body.raw_wpm,
        accuracy=body.accuracy,
        errors=body.errors,
        duration_ms=run["dur"],
        missed_keys=body.missed_keys,
        verified=True,
        ticket_id=run["jti"],
    )
    db.add(attempt)
    try:
        db.commit()
    except IntegrityError as e:
        db.rollback()
        # only the unique ticket_id means "saved twice"; any other integrity error is a real failure
        if getattr(getattr(e.orig, "diag", None), "constraint_name", None) != "attempts_ticket_id_key":
            raise
        raise HTTPException(409, "This test was already saved") from None
    return {"id": attempt.id}
