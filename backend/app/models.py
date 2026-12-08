from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, UniqueConstraint, false, func, text
from sqlalchemy.dialects.postgresql import JSONB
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
    __table_args__ = (UniqueConstraint("language_id", "position"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    # on purpose: a language removed from the content takes its history and leaderboard with it
    language_id: Mapped[int] = mapped_column(ForeignKey("languages.id", ondelete="CASCADE"))
    # stable identity from the content file (e.g. "git-branches"); the seed matches lessons by it
    key: Mapped[str] = mapped_column(String(64), unique=True)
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


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # stored lowercase (normalized by the API), so a plain unique constraint is case-insensitive
    username: Mapped[str] = mapped_column(String(32), unique=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    # granted only by the app.scripts.make_admin command, never through the API
    is_admin: Mapped[bool] = mapped_column(server_default=false())
    # set by an admin: cannot log in, rejected on every request, hidden from the leaderboard; the name stays taken
    is_blocked: Mapped[bool] = mapped_column(server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Attempt(Base):
    """One finished lesson or test. Only verified attempts (typed and checked by the server) can rank."""

    __tablename__ = "attempts"
    __table_args__ = (
        CheckConstraint("mode IN ('lesson', 'test')", name="ck_attempts_mode"),
        CheckConstraint("accuracy >= 0 AND accuracy <= 100", name="ck_attempts_accuracy"),
        CheckConstraint("wpm >= 0", name="ck_attempts_wpm"),
        # leaderboard: only the rows that can rank (60 s verified tests at >= 90%), already in ranking order,
        # so the query reads a small index instead of every attempt
        Index(
            "ix_attempts_leaderboard",
            "language_id",
            "user_id",
            text("wpm DESC"),
            text("accuracy DESC"),
            postgresql_where=text("mode = 'test' AND duration_ms = 60000 AND verified AND accuracy >= 90"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # a lesson removed from the content keeps its attempts, without the link
    lesson_id: Mapped[int | None] = mapped_column(ForeignKey("lessons.id", ondelete="SET NULL"), index=True)
    # on purpose: a language removed from the content takes its history and leaderboard with it
    language_id: Mapped[int] = mapped_column(ForeignKey("languages.id", ondelete="CASCADE"))
    mode: Mapped[str] = mapped_column(String(10))
    wpm: Mapped[int]
    accuracy: Mapped[float]
    # unknown (NULL) for guest progress imported at login: only the best score was kept in the browser
    raw_wpm: Mapped[int | None]
    errors: Mapped[int | None]
    duration_ms: Mapped[int | None]
    missed_keys: Mapped[dict[str, int]] = mapped_column(JSONB, server_default="{}")
    verified: Mapped[bool]
    # id of the run ticket a test was saved with: unique, so one test run can be saved only once
    ticket_id: Mapped[str | None] = mapped_column(String(36), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SiteText(Base):
    """Editable page text, one row per key (e.g. "bio" on the About page). Shown as plain text, never as HTML."""

    __tablename__ = "site_texts"

    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    text: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Feedback(Base):
    """A message from the About page. Only admins can read it (it may hold a phone number)."""

    __tablename__ = "feedback"
    __table_args__ = (CheckConstraint("char_length(message) BETWEEN 1 AND 2000", name="ck_feedback_message"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    message: Mapped[str] = mapped_column(Text)
    phone: Mapped[str | None] = mapped_column(String(32))
    # a deleted account keeps its feedback (user_id becomes NULL); the admin's delete marks it so it reads
    # "deleted user" instead of "guest"
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    from_deleted_user: Mapped[bool] = mapped_column(server_default=false())
    is_read: Mapped[bool] = mapped_column(server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
