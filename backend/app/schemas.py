"""API response shapes. Kept separate from the ORM models so the API never leaks columns by accident."""

from pydantic import BaseModel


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
