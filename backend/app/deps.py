"""Shared FastAPI dependencies."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.security import COOKIE_NAME, user_id_from_token

DB = Annotated[Session, Depends(get_db)]


def optional_user(request: Request, db: DB) -> User | None:
    token = request.cookies.get(COOKIE_NAME)
    user_id = user_id_from_token(token) if token else None
    return db.get(User, user_id) if user_id is not None else None


OptionalUser = Annotated[User | None, Depends(optional_user)]


def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise HTTPException(401, "Not logged in")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def admin_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    # 403 for guests too (not 401): an admin page is not something logging in would open
    if user is None or not user.is_admin:
        raise HTTPException(403, "Admins only")
    return user


AdminUser = Annotated[User, Depends(admin_user)]
