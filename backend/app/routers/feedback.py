"""Feedback from the About page. Anyone can send; there is no way for a non-admin to read any of it.

Never log the message or the phone number: they are personal data meant for the site owner only.
"""

from fastapi import APIRouter, Request, status

from app.deps import DB, OptionalUser
from app.models import Feedback
from app.routers.auth import _client_ip, _too_many
from app.schemas import FeedbackIn
from app.security import feedback_limiter, feedback_site_limiter

router = APIRouter(tags=["feedback"])


@router.post("/feedback", status_code=status.HTTP_204_NO_CONTENT)
def send_feedback(body: FeedbackIn, request: Request, db: DB, user: OptionalUser) -> None:
    if (wait := feedback_limiter.hit(f"feedback:ip:{_client_ip(request)}")) is not None:
        raise _too_many(wait)
    if body.hp_field:
        # a bot filled the hidden field: answer like a success so it does not learn to skip it
        return
    # site-wide cap: many IPs together still cannot fill the (small, free-tier) database
    if (wait := feedback_site_limiter.hit("feedback:all")) is not None:
        raise _too_many(wait)
    db.add(Feedback(message=body.message, phone=body.phone, user_id=user.id if user else None))
    db.commit()
