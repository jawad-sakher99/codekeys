"""Register, login, logout. The session is a JWT in an httpOnly cookie (see PROJECT_GUIDE: why a cookie)."""

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import or_, select

from app.config import get_settings
from app.deps import DB, CurrentUser
from app.models import User
from app.schemas import LoginIn, RegisterIn, UserOut
from app.security import COOKIE_NAME, auth_limiter, check_login, create_token, hash_password

router = APIRouter(prefix="/auth", tags=["auth"])


def _limit(*keys: str) -> None:
    for key in keys:
        if (wait := auth_limiter.hit(key)) is not None:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Too many attempts. Try again in a few minutes.",
                headers={"Retry-After": str(int(wait) + 1)},
            )


def _client_ip(request: Request) -> str:
    # behind a proxy, uvicorn --proxy-headers --forwarded-allow-ips=<proxy> puts the real IP here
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
    return UserOut(id=user.id, username=user.username, email=user.email)


@router.post("/register", status_code=201)
def register(body: RegisterIn, request: Request, response: Response, db: DB) -> UserOut:
    _limit(f"register:ip:{_client_ip(request)}")
    if db.scalar(select(User.id).where(User.username == body.username)):
        raise HTTPException(409, "Username is taken")
    if db.scalar(select(User.id).where(User.email == body.email)):
        raise HTTPException(409, "Email is already registered")
    user = User(username=body.username, email=body.email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    return _start_session(response, user)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: DB) -> UserOut:
    # per IP (one attacker, many accounts) and per account (many IPs, one account)
    _limit(f"login:ip:{_client_ip(request)}", f"login:user:{body.login}")
    user = db.scalar(select(User).where(or_(User.username == body.login, User.email == body.login)))
    if not check_login(body.password, user.password_hash if user else None):
        # same message for unknown user and wrong password: do not reveal which accounts exist
        raise HTTPException(401, "Wrong username or password")
    return _start_session(response, user)


@router.post("/logout", status_code=204)
def logout(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(COOKIE_NAME, path="/", secure=settings.cookie_secure, httponly=True, samesite="lax")


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut(id=user.id, username=user.username, email=user.email)
