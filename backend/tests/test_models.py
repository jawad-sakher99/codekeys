import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Language, Lesson, LessonItem


def make_language(db: Session) -> Language:
    lang = Language(slug="git", name="Git & GitHub CLI", position=1)
    lang.lessons = [
        Lesson(
            key="git-second",
            level=1,
            position=2,
            title="Second",
            items=[LessonItem(position=1, text="b", explanation="B")],
        ),
        Lesson(
            level=1,
            position=1,
            key="git-first",
            title="First",
            items=[
                LessonItem(position=2, text="y", explanation="Y"),
                LessonItem(position=1, text="x", explanation="X"),
            ],
        ),
    ]
    db.add(lang)
    db.flush()
    db.expire_all()
    return lang


def test_relationships_are_ordered_by_position(db: Session):
    lang = make_language(db)
    assert [lesson.title for lesson in lang.lessons] == ["First", "Second"]
    assert [item.text for item in lang.lessons[0].items] == ["x", "y"]


def test_deleting_a_language_deletes_its_lessons_and_items(db: Session):
    db.delete(make_language(db))
    db.flush()
    assert db.scalars(select(Lesson)).all() == []
    assert db.scalars(select(LessonItem)).all() == []


def test_lesson_position_is_unique_per_language(db: Session):
    lang = make_language(db)
    db.add(Lesson(language_id=lang.id, key="git-dup", level=2, position=1, title="Duplicate"))
    with pytest.raises(IntegrityError):
        db.flush()
