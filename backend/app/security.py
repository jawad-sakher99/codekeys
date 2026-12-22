"""Passwords, login tokens and the login rate limit."""

import time
import uuid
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
    if len(password.encode()) > 72:
        # bcrypt>=5 raises on longer input; no stored password can be that long (register refuses it)
        password_hash = None
    if password_hash is None:
        verify_password(password[:72], _DUMMY_HASH)
        return False
    return verify_password(password, password_hash)


def create_token(user_id: int) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {"typ": "login", "sub": str(user_id), "iat": now, "exp": now + timedelta(days=settings.token_days)}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def user_id_from_token(token: str) -> int | None:
    """The user id inside a valid, unexpired token, or None for anything else."""
    try:
        payload = jwt.decode(
            token, get_settings().jwt_secret, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]}
        )
        # every token type is signed with the same key: only a login token may open a session
        return int(payload["sub"]) if payload.get("typ") == "login" else None
    except (jwt.InvalidTokenError, ValueError):
        return None


class RateLimiter:
    """At most `limit` hits per `window` seconds for each key (e.g. "login:ip:1.2.3.4").

    shortcut: in-memory and per process. Fine for one API instance; with several instances or restarts
    that must keep counts, move it to Redis or the database.
    """

    def __init__(self, limit: int, window: float, max_keys: int = 10_000):
        self.limit = limit
        self.max_keys = max_keys
        self.window = window
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()  # sync endpoints run in a thread pool

    def hit(self, key: str, now: float | None = None) -> float | None:
        """Record a hit if allowed. Returns None if allowed, or the seconds to wait if the limit is reached.
        Check and record happen under one lock, so parallel requests cannot all slip under the limit."""
        now = time.monotonic() if now is None else now
        with self._lock:
            if len(self._hits) > self.max_keys:
                # keep memory bounded: drop every key whose hits have all left the window
                self._hits = defaultdict(
                    deque, {k: h for k, h in self._hits.items() if h and h[-1] > now - self.window}
                )
            hits = self._hits[key]
            while hits and hits[0] <= now - self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                return hits[0] + self.window - now
            hits.append(now)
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


def create_test_token(language_id: int, item_ids: list[int], duration_ms: int) -> str:
    """Items ticket, handed out with the test: which items, which language, how long. It cannot save a result
    by itself (only a run ticket can), so it lives a day: a page left open for hours still starts a test."""
    now = datetime.now(UTC)
    payload = {
        "typ": "test",
        "lang": language_id,
        "items": item_ids,
        "dur": duration_ms,
        "iat": now,
        "exp": now + timedelta(hours=24),
    }
    return jwt.encode(payload, get_settings().jwt_secret, algorithm=ALGORITHM)


def create_run_token(user_id: int, items_ticket: dict) -> str:
    """Run ticket, issued when a logged-in user starts typing. Bound to that user, used once (`jti` is
    stored with the result), with a precise server start time, and dead soon after the test ends."""
    now = time.time()
    payload = {
        "typ": "run",
        "sub": str(user_id),
        "jti": str(uuid.uuid4()),
        "lang": items_ticket["lang"],
        "items": items_ticket["items"],
        "dur": items_ticket["dur"],
        "started": now,
        "iat": int(now),
        "exp": int(now + items_ticket["dur"] / 1000 + RUN_GRACE_S),
    }
    return jwt.encode(payload, get_settings().jwt_secret, algorithm=ALGORITHM)


# time after the end of a test to send its result (slow network, a retry)
RUN_GRACE_S = 60


def read_ticket(token: str, typ: str) -> dict | None:
    """The payload of a valid, unexpired ticket of this type, or None."""
    try:
        payload = jwt.decode(
            token, get_settings().jwt_secret, algorithms=[ALGORITHM], options={"require": ["exp", "iat"]}
        )
    except jwt.InvalidTokenError:
        return None
    # login tokens and the two ticket types share the signing key: the type must match
    return payload if payload.get("typ") == typ else None


# reading lessons, tests and the leaderboard without an account, per IP: a guest makes about 5 requests per
# lesson, so a whole classroom behind one IP fits; a scraper does not
guest_limiter = RateLimiter(limit=600, window=300)
# feedback messages per IP: enough for a person with a follow-up, too slow to flood the admin's inbox
feedback_limiter = RateLimiter(limit=5, window=600)
# all saved feedback together, per hour: far above real use, a ceiling for a spam run from many IPs
feedback_site_limiter = RateLimiter(limit=100, window=3600)
