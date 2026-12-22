"""Guest mode: what someone without an account may read. One language is free, the others need a login."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request

from app.deps import _session_user, current_user
from app.models import User
from app.routers.auth import _client_ip, _too_many
from app.security import guest_limiter

FREE_LANGUAGE = "git"  # same as the frontend (src/session.ts)


def visitor(request: Request, user: Annotated[User | None, Depends(_session_user)]) -> User | None:
    """The logged-in user, or None for a guest. Guests are rate-limited per IP; members are not.

    A blocked account is refused as everywhere else (it does not turn into a guest). The frontend sends X-Member
    while it shows someone as logged in: if that session has expired they get the usual 401, not guest data.
    The header can only take access away, so it does not matter that anyone can send it.
    """
    if user is not None or "x-member" in request.headers:
        return current_user(user)
    if (wait := guest_limiter.hit(f"guest:{_client_ip(request)}")) is not None:
        raise _too_many(wait)
    return None


Visitor = Annotated[User | None, Depends(visitor)]


def require_language(user: User | None, slug: str) -> None:
    if user is None and slug != FREE_LANGUAGE:
        raise HTTPException(401, "Not logged in")
