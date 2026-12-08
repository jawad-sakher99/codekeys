"""Admin-only endpoints. The router-level dependency checks the role on every route, so none can forget it."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select, update

from app.deps import DB, admin_user
from app.models import Attempt, Feedback, User
from app.schemas import AdminUserOut, AdminUsersOut, FeedbackOut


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
            from_deleted_user=f.from_deleted_user,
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


USERS_PAGE_SIZE = 50


@router.get("/users")
def list_users(db: DB, page: Annotated[int, Query(ge=1, le=100_000)] = 1) -> AdminUsersOut:
    """Newest sign-up first. Selects named columns only, so no secret can reach the answer."""
    activity = (
        select(Attempt.user_id, func.count().label("attempts"), func.max(Attempt.created_at).label("last"))
        .group_by(Attempt.user_id)
        .subquery()
    )
    rows = db.execute(
        select(
            User.id,
            User.username,
            User.created_at,
            User.is_admin,
            User.is_blocked,
            func.coalesce(activity.c.attempts, 0),
            activity.c.last,
        )
        .outerjoin(activity, activity.c.user_id == User.id)
        .order_by(User.created_at.desc(), User.id.desc())
        .limit(USERS_PAGE_SIZE)
        .offset((page - 1) * USERS_PAGE_SIZE)
    )
    return AdminUsersOut(
        total=db.scalar(select(func.count()).select_from(User)),
        page=page,
        page_size=USERS_PAGE_SIZE,
        users=[
            AdminUserOut(id=i, username=u, created_at=c, attempts=n, last_activity=last, is_admin=a, is_blocked=b)
            for i, u, c, a, b, n, last in rows
        ],
    )


def _member(db: DB, user_id: int) -> User:
    """A normal account an admin may moderate. Admins (the caller included) are never blocked or deleted here."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "No such user")
    if user.is_admin:
        raise HTTPException(403, "Admins cannot be blocked or deleted")
    return user


@router.post("/users/{user_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def block_user(user_id: int, db: DB) -> None:
    _member(db, user_id).is_blocked = True
    db.commit()


@router.post("/users/{user_id}/unblock", status_code=status.HTTP_204_NO_CONTENT)
def unblock_user(user_id: int, db: DB) -> None:
    _member(db, user_id).is_blocked = False
    db.commit()


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, db: DB) -> None:
    """Permanent. Attempts go with the account (ON DELETE CASCADE); feedback stays, marked "deleted user"."""
    user = _member(db, user_id)
    db.execute(update(Feedback).where(Feedback.user_id == user.id).values(from_deleted_user=True))
    db.delete(user)
    db.commit()
