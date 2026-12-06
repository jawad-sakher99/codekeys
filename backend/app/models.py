from sqlalchemy import ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Language(Base):
    __tablename__ = "languages"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(32), unique=True)
    name: Mapped[str] = mapped_column(String(64))
    # display order on the home page
    position: Mapped[int]

    lessons: Mapped[list["Lesson"]] = relationship(
        back_populates="language", order_by="Lesson.position", cascade="all, delete-orphan"
    )


class Lesson(Base):
    __tablename__ = "lessons"
    # "position" instead of "order": ORDER is an SQL keyword.
    # The unique (language_id, position) also serves as the index for language_id lookups.
    # The title identifies a lesson for the seed script, so it is unique per language too.
    __table_args__ = (
        UniqueConstraint("language_id", "position"),
        UniqueConstraint("language_id", "title", name="uq_lessons_language_id_title"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    language_id: Mapped[int] = mapped_column(ForeignKey("languages.id", ondelete="CASCADE"))
    level: Mapped[int]
    position: Mapped[int]
    title: Mapped[str] = mapped_column(String(128))

    language: Mapped[Language] = relationship(back_populates="lessons")
    items: Mapped[list["LessonItem"]] = relationship(
        back_populates="lesson", order_by="LessonItem.position", cascade="all, delete-orphan"
    )


class LessonItem(Base):
    __tablename__ = "lesson_items"
    __table_args__ = (UniqueConstraint("lesson_id", "position"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id", ondelete="CASCADE"))
    position: Mapped[int]
    text: Mapped[str] = mapped_column(Text)
    explanation: Mapped[str] = mapped_column(Text)

    lesson: Mapped[Lesson] = relationship(back_populates="items")
