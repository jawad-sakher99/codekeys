"""Admin-only endpoints. The router-level dependency checks the role on every route, so none can forget it."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select

from app.deps import DB, admin_user
from app.models import Feedback, User
from app.schemas import FeedbackOut


def _no_store(response: Response) -> None:
    # admin answers hold personal data (phone numbers): no browser or proxy cache may keep a copy
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_user), Depends(_no_store)])

# shortcut: one page of the newest messages; add paging if the inbox ever holds more than this
MAX_FEEDBACK = 500


@router.get("/feedback")
def list_feedback(db: DB) -> list[FeedbackOut]:
    rows = db.execute(
        select(Feedback, User.username)
        .outerjoin(User, Feedback.user_id == User.id)
        .order_by(Feedback.created_at.desc(), Feedback.id.desc())
        .limit(MAX_FEEDBACK)
    )
    return [
        FeedbackOut(
            id=f.id,
            message=f.message,
            phone=f.phone,
            username=username,
            is_read=f.is_read,
            created_at=f.created_at,
        )
        for f, username in rows
    ]


@router.get("/feedback/unread-count")
def unread_count(db: DB) -> dict[str, int]:
    return {"count": db.scalar(select(func.count()).where(Feedback.is_read.is_(False)))}


def _get(db: DB, feedback_id: int) -> Feedback:
    row = db.get(Feedback, feedback_id)
    if row is None:
        raise HTTPException(404, "No such feedback")
    return row


@router.post("/feedback/{feedback_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_read(feedback_id: int, db: DB) -> None:
    _get(db, feedback_id).is_read = True
    db.commit()


@router.delete("/feedback/{feedback_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_feedback(feedback_id: int, db: DB) -> None:
    db.delete(_get(db, feedback_id))
    db.commit()
