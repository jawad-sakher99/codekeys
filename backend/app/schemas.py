"""API response shapes. Kept separate from the ORM models so the API never leaks columns by accident."""

import re
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, EmailStr, Field, StringConstraints, field_validator


class LanguageOut(BaseModel):
    slug: str
    name: str
    lesson_count: int


class LessonSummary(BaseModel):
    id: int
    key: str
    level: int
    position: int
    title: str
    item_count: int


class ItemOut(BaseModel):
    text: str
    explanation: str


class LessonOut(BaseModel):
    id: int
    key: str
    language: str
    level: int
    position: int
    title: str
    items: list[ItemOut]
    next_lesson_id: int | None
    previous_lesson_key: str | None


def _password_bytes(value: str) -> str:
    # bcrypt only uses the first 72 bytes and bcrypt>=5 rejects longer input: refuse it clearly instead
    if len(value.encode()) > 72:
        raise ValueError("Password must be at most 72 bytes")
    return value


Password = Annotated[str, StringConstraints(min_length=8), AfterValidator(_password_bytes)]


class RegisterIn(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[A-Za-z0-9_-]{3,32}$")]
    email: EmailStr
    password: Password
    # hidden in the form: people never fill it, sign-up bots do (same trap as FeedbackIn)
    hp_field: Annotated[str, Field(default="", max_length=200)]

    @field_validator("email")
    @classmethod
    def _lower_email(cls, value: str) -> str:
        return value.lower()


class LoginIn(BaseModel):
    # username or email
    login: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=254)]
    password: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    # only tells the frontend which buttons to show; every admin endpoint checks it again on the server
    is_admin: bool = False


MAX_WPM = 250


class AttemptIn(BaseModel):
    """A finished lesson, as measured by the browser. The server re-checks it before saving."""

    lesson_id: int
    wpm: int = Field(ge=0, le=MAX_WPM)
    raw_wpm: int = Field(ge=0, le=1000)
    accuracy: float = Field(ge=0, le=100)
    errors: int = Field(ge=0, le=100_000)
    duration_ms: int = Field(gt=0, le=6 * 3600 * 1000)
    missed_keys: dict[Annotated[str, StringConstraints(min_length=1, max_length=2)], Annotated[int, Field(ge=1)]] = (
        Field(default_factory=dict, max_length=200)
    )


class ProgressOut(BaseModel):
    """Best result for one lesson; same shape as the guest progress the browser keeps."""

    stars: int
    bestWpm: int  # noqa: N815 (matches the frontend's LessonProgress)
    bestAccuracy: float  # noqa: N815


class GuestProgressIn(BaseModel):
    """One lesson of the progress a guest's browser kept. Its stars are ignored: they follow from the accuracy."""

    bestWpm: int = Field(ge=0, le=MAX_WPM)  # noqa: N815
    bestAccuracy: float = Field(ge=0, le=100)  # noqa: N815


class AttemptOut(BaseModel):
    id: int
    stars: int
    progress: dict[str, ProgressOut]


class TestOut(BaseModel):
    """A timed test: random single-line items and the signed ticket to submit the result with."""

    language: str
    duration_ms: int
    items: list[str]
    token: str


class TestAttemptIn(BaseModel):
    token: str = Field(max_length=4000)
    wpm: int = Field(ge=0, le=MAX_WPM)
    raw_wpm: int = Field(ge=0, le=1000)
    accuracy: float = Field(ge=0, le=100)
    errors: int = Field(ge=0, le=100_000)
    missed_keys: dict[Annotated[str, StringConstraints(min_length=1, max_length=2)], Annotated[int, Field(ge=1)]] = (
        Field(default_factory=dict, max_length=200)
    )


class LanguageStats(BaseModel):
    slug: str
    name: str
    lesson_count: int
    lessons_passed: int
    best_wpm: int | None  # verified attempts only (lessons and tests)
    tests_taken: int
    best_test_wpm: int | None  # best verified 60 s test


class HistoryPoint(BaseModel):
    created_at: datetime
    language: str
    mode: str
    wpm: int
    accuracy: float


class StatsOut(BaseModel):
    languages: list[LanguageStats]
    history: list[HistoryPoint]  # oldest first, the last 50 verified attempts
    missed_keys: list[tuple[str, int]]  # top 10, most missed first
    streak_days: int  # consecutive local days with an attempt, ending today (or yesterday)


class LeaderboardRow(BaseModel):
    rank: int
    username: str  # never the email
    wpm: int
    accuracy: float
    created_at: datetime


class LeaderboardOut(BaseModel):
    language: str
    entries: list[LeaderboardRow]  # top 20
    you: LeaderboardRow | None  # the logged-in user's row, also when outside the top 20


def _no_nul(value: str) -> str:
    # PostgreSQL text cannot hold NUL: refuse it here (422) instead of failing at commit (500)
    if "\x00" in value:
        raise ValueError("Text cannot contain NUL characters")
    return value


class BioIn(BaseModel):
    # plain text: React renders it as text (no HTML), so any other characters are safe to store
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000), AfterValidator(_no_nul)]


class BioOut(BaseModel):
    bio: str


def _phone(value: str | None) -> str | None:
    # spaces, dashes, dots and brackets are fine; 7-15 digits (the E.164 maximum), optional leading +.
    # The error never repeats the number (error messages may end up in logs or screenshots).
    value = (value or "").strip()
    if not value:
        return None
    digits = sum(ch.isdigit() for ch in value)
    if not re.fullmatch(r"\+?[0-9 ().-]+", value) or not 7 <= digits <= 15:
        raise ValueError("Enter a phone number with 7 to 15 digits, for example +962 7 9123 4567")
    return value


class FeedbackIn(BaseModel):
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000), AfterValidator(_no_nul)
    ]
    phone: Annotated[str | None, Field(default=None, max_length=32), AfterValidator(_phone)]
    # honeypot: hidden from people, so only bots fill it (see routers/feedback.py). A name no browser or
    # password manager autofills, so a real message is never mistaken for spam.
    hp_field: Annotated[str, Field(default="", max_length=200)]


class FeedbackOut(BaseModel):
    id: int
    message: str
    phone: str | None
    # None = sent by a guest, or by an account deleted since (then from_deleted_user is true)
    username: str | None
    from_deleted_user: bool
    is_read: bool
    created_at: datetime


class AdminUserOut(BaseModel):
    """One row of the admin's user list: activity only, never the email or the password hash."""

    id: int
    username: str
    created_at: datetime
    attempts: int
    # time of the newest saved lesson or test; None = never saved one
    last_activity: datetime | None
    is_admin: bool
    is_blocked: bool


class AdminUsersOut(BaseModel):
    total: int
    page: int
    page_size: int
    users: list[AdminUserOut]
