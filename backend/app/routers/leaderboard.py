"""Leaderboard per language: best 60 s test per user, accuracy >= 90%, verified results only."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import Select, func, literal_column, select
from sqlalchemy.dialects.postgresql import distinct_on

from app.deps import DB, optional_user
from app.models import Attempt, Language, User
from app.schemas import LeaderboardOut, LeaderboardRow

router = APIRouter(tags=["leaderboard"])

TOP = 20
RANKED_DURATION_MS = 60_000
MIN_ACCURACY = 90


def best_per_user(language_id: int) -> Select:
    """Step 1: one row per user, their best qualifying test (PostgreSQL DISTINCT ON keeps the first row)."""
    return (
        select(Attempt.user_id, Attempt.wpm, Attempt.accuracy, Attempt.created_at)
        .where(
            Attempt.language_id == language_id,
            # literals, not bound parameters: they must match the partial index's WHERE even when psycopg
            # prepares the statement and PostgreSQL switches to a generic plan
            Attempt.mode == literal_column("'test'"),
            Attempt.duration_ms == literal_column(str(RANKED_DURATION_MS)),
            Attempt.verified,
            Attempt.accuracy >= literal_column(str(MIN_ACCURACY)),
        )
        .ext(distinct_on(Attempt.user_id))
        .order_by(Attempt.user_id, Attempt.wpm.desc(), Attempt.accuracy.desc(), Attempt.created_at)
    )


@router.get("/leaderboard/{slug}")
def leaderboard(slug: str, db: DB, user: Annotated[User | None, Depends(optional_user)]) -> LeaderboardOut:
    language_id = db.scalar(select(Language.id).where(Language.slug == slug))
    if language_id is None:
        raise HTTPException(404, "Language not found")

    best = best_per_user(language_id).subquery()
    # 2. rank them: equal WPM and accuracy share a rank; the earlier result is listed first
    ranked = (
        select(
            func.rank().over(order_by=(best.c.wpm.desc(), best.c.accuracy.desc())).label("rank"),
            best.c.user_id,
            User.username,
            best.c.wpm,
            best.c.accuracy,
            best.c.created_at,
        )
        .join(User, User.id == best.c.user_id)
        .subquery()
    )
    order = (ranked.c.rank, ranked.c.created_at, ranked.c.user_id)
    row = lambda r: LeaderboardRow(  # noqa: E731
        rank=r.rank, username=r.username, wpm=r.wpm, accuracy=r.accuracy, created_at=r.created_at
    )

    entries = [row(r) for r in db.execute(select(ranked).order_by(*order).limit(TOP))]
    you = None
    if user is not None:
        mine = db.execute(select(ranked).where(ranked.c.user_id == user.id)).first()
        you = row(mine) if mine else None
    return LeaderboardOut(language=slug, entries=entries, you=you)
