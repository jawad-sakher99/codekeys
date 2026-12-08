"""API response shapes. Kept separate from the ORM models so the API never leaks columns by accident."""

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


class ProgressIn(BaseModel):
    stars: int = Field(ge=0, le=3)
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


class BioIn(BaseModel):
    # plain text: React renders it as text (no HTML), so any characters are safe to store
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)]


class BioOut(BaseModel):
    bio: str
