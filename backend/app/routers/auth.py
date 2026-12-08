"""Register, login, logout. The session is a JWT in an httpOnly cookie (see PROJECT_GUIDE: why a cookie)."""

import hmac
import ipaddress
import logging

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.deps import DB, CurrentUser
from app.models import User
from app.schemas import LoginIn, RegisterIn, UserOut
from app.security import COOKIE_NAME, auth_limiter, check_login, create_token, hash_password, ip_limiter

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger(__name__)


def _too_many(wait: float) -> HTTPException:
    return HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        "Too many attempts. Try again in a few minutes.",
        headers={"Retry-After": str(int(wait) + 1)},
    )


def _limit(key: str, limiter=auth_limiter) -> None:
    if (wait := limiter.hit(key)) is not None:
        raise _too_many(wait)


def _client_ip(request: Request) -> str:
    """The visitor's IP, for rate limits. Only a header that the edge in front of us sets itself is trusted.

    - Through Vercel (backup site): the request carries the origin secret, and Vercel sets x-vercel-forwarded-for
      to the visitor's IP, overwriting anything the visitor sent. Without the secret that header is ignored.
    - Straight to Render (main site): Render's edge (Cloudflare) sets CF-Connecting-IP and refuses requests that send
      their own (checked live on 2026-12-08). X-Forwarded-For is not used: Render keeps what the visitor sent.
    - Docker: nginx sets X-Forwarded-For itself and uvicorn --proxy-headers puts it in request.client.
    - Local dev: the direct peer.
    """
    settings = get_settings()
    sent_secret = request.headers.get("x-origin-secret", "")
    if settings.origin_secret and hmac.compare_digest(sent_secret.encode(), settings.origin_secret.encode()):
        header = "x-vercel-forwarded-for"
    elif settings.render:
        header = "cf-connecting-ip"
    else:
        return request.client.host if request.client else "unknown"
    # the edge sends exactly one address; anything else (a list, garbage) is not trusted
    try:
        return str(ipaddress.ip_address(request.headers.get(header, "").strip()))
    except ValueError:
        # no IP in the log (personal data); this line in Render's logs means all visitors share one rate limit
        log.warning("%s missing or invalid: rate limit keyed on the proxy IP", header)
        return request.client.host if request.client else "unknown"


def _start_session(response: Response, user: User) -> UserOut:
    settings = get_settings()
    response.set_cookie(
        COOKIE_NAME,
        create_token(user.id),
        max_age=settings.token_days * 24 * 3600,
        httponly=True,  # JavaScript cannot read it, so an XSS bug cannot steal the session
        secure=settings.cookie_secure,
        samesite="lax",  # not sent on cross-site POSTs: first line of defense against CSRF
        path="/",
    )
    return UserOut(id=user.id, username=user.username, email=user.email, is_admin=user.is_admin)


@router.post("/register", status_code=201)
def register(body: RegisterIn, request: Request, response: Response, db: DB) -> UserOut:
    _limit(f"register:ip:{_client_ip(request)}")
    if body.hp_field:
        # a bot filled the hidden field: answer like a success so it does not learn, but save nothing and log no one in
        return UserOut(id=0, username=body.username, email=body.email, is_admin=False)
    if db.scalar(select(User.id).where(User.username == body.username)):
        raise HTTPException(409, "Username is taken")
    if db.scalar(select(User.id).where(User.email == body.email)):
        raise HTTPException(409, "Email is already registered")
    user = User(username=body.username, email=body.email, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # someone took the name or email between the checks above and now
        db.rollback()
        raise HTTPException(409, "Username or email is already registered") from None
    return _start_session(response, user)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: DB) -> UserOut:
    # per IP: every try counts (one attacker, many accounts)
    _limit(f"login:ip:{_client_ip(request)}", ip_limiter)
    user = db.scalar(select(User).where(or_(User.username == body.login, User.email == body.login)))
    # per account, keyed by the account (username or email give the same key). The slot is taken BEFORE
    # the password check (no race between parallel requests) and given back on success, so in effect
    # only failures count. Someone guessing can still block an account for 5 minutes at most.
    account = f"login:user:{user.id if user else body.login}"
    _limit(account)
    if not check_login(body.password, user.password_hash if user else None):
        # same message for unknown user and wrong password: do not reveal which accounts exist
        raise HTTPException(401, "Wrong username or password")
    # after the password check: a guesser does not learn which accounts are blocked
    if user.is_blocked:
        raise HTTPException(403, "This account is blocked")
    auth_limiter.forget(account)
    return _start_session(response, user)


@router.post("/logout", status_code=204)
def logout(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(COOKIE_NAME, path="/", secure=settings.cookie_secure, httponly=True, samesite="lax")


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut(id=user.id, username=user.username, email=user.email, is_admin=user.is_admin)
