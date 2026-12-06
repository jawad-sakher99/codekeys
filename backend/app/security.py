"""Passwords, login tokens and the login rate limit."""

import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from threading import Lock

import bcrypt
import jwt

from app.config import get_settings

COOKIE_NAME = "codekeys_session"
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    # bcrypt: slow on purpose and salted, so a leaked table cannot be reversed quickly
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


# A real hash to compare against when the user does not exist, so "unknown user" and "wrong password"
# take the same time and the response time does not reveal which usernames exist.
_DUMMY_HASH = hash_password("timing-equalizer-not-a-real-password")


def check_login(password: str, password_hash: str | None) -> bool:
    if password_hash is None:
        verify_password(password, _DUMMY_HASH)
        return False
    return verify_password(password, password_hash)


def create_token(user_id: int) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {"sub": str(user_id), "iat": now, "exp": now + timedelta(days=settings.token_days)}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def user_id_from_token(token: str) -> int | None:
    """The user id inside a valid, unexpired token, or None for anything else."""
    try:
        payload = jwt.decode(
            token, get_settings().jwt_secret, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]}
        )
        return int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None


class RateLimiter:
    """At most `limit` hits per `window` seconds for each key (e.g. "login:ip:1.2.3.4").

    shortcut: in-memory and per process. Fine for one API instance; with several instances or restarts
    that must keep counts, move it to Redis or the database.
    """

    def __init__(self, limit: int, window: float):
        self.limit = limit
        self.window = window
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()  # sync endpoints run in a thread pool

    def wait(self, key: str, now: float | None = None) -> float | None:
        """Seconds to wait if `key` is at its limit, else None. Records nothing."""
        now = time.monotonic() if now is None else now
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] <= now - self.window:
                hits.popleft()
            return hits[0] + self.window - now if len(hits) >= self.limit else None

    def hit(self, key: str, now: float | None = None) -> float | None:
        """Record a hit if allowed. Returns None if allowed, or the seconds to wait if the limit is reached."""
        now = time.monotonic() if now is None else now
        if (wait := self.wait(key, now)) is not None:
            return wait
        with self._lock:
            self._hits[key].append(now)
        return None

    def forget(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


# 10 per 5 minutes per account (failed logins) and per IP (registrations): plenty for a human,
# far too slow for password guessing
auth_limiter = RateLimiter(limit=10, window=300)
# logins per IP: higher, because a school or office can share one IP
ip_limiter = RateLimiter(limit=30, window=300)
