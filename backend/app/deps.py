"""Shared FastAPI dependencies."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import User
from app.security import COOKIE_NAME, user_id_from_token

DB = Annotated[Session, Depends(get_db)]


def clear_session(response: Response) -> None:
    """Remove the login cookie (same attributes as when it was set): logout, and a blocked account's next request."""
    response.delete_cookie(COOKIE_NAME, path="/", secure=get_settings().cookie_secure, httponly=True, samesite="lax")


def _session_user(request: Request, db: DB) -> User | None:
    """The user the login cookie points to (blocked or not), loaded fresh on every request."""
    token = request.cookies.get(COOKIE_NAME)
    user_id = user_id_from_token(token) if token else None
    return db.get(User, user_id) if user_id is not None else None


def optional_user(user: Annotated[User | None, Depends(_session_user)]) -> User | None:
    # a blocked account counts as a guest wherever a login is optional (e.g. sending feedback)
    return None if user is None or user.is_blocked else user


OptionalUser = Annotated[User | None, Depends(optional_user)]


def current_user(user: Annotated[User | None, Depends(_session_user)]) -> User:
    if user is None:
        raise HTTPException(401, "Not logged in")
    # checked here, where every request loads its user, not only at login: a block works on the next request
    if user.is_blocked:
        # also drop the cookie: the session is over for good, an unblock does not log them back in by itself
        gone = Response()
        clear_session(gone)
        raise HTTPException(401, "This account is blocked", headers={"set-cookie": gone.headers["set-cookie"]})
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def admin_user(user: CurrentUser) -> User:
    # guests get 401 like everywhere else (the whole site needs a login); logged-in non-admins get 403
    if not user.is_admin:
        raise HTTPException(403, "Admins only")
    return user


AdminUser = Annotated[User, Depends(admin_user)]
