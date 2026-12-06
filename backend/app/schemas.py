"""API response shapes. Kept separate from the ORM models so the API never leaks columns by accident."""

from typing import Annotated

from pydantic import AfterValidator, BaseModel, EmailStr, StringConstraints, field_validator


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
