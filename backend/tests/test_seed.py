from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Language, Lesson, LessonItem
from app.seed.schema import LanguageIn, load_content
from app.seed.seed import seed


def count(db: Session, model) -> int:
    return db.scalar(select(func.count()).select_from(model))


def ids(db: Session, model) -> list[int]:
    return list(db.scalars(select(model.id).order_by(model.id)))


def small_language(n_items: int = 8, n_lessons: int = 2) -> LanguageIn:
    return LanguageIn.model_validate(
        {
            "slug": "demo",
            "name": "Demo",
            "position": 99,
            "lessons": [
                {
                    "level": 1,
                    "title": f"Lesson {lesson}",
                    "items": [{"text": f"item {i}", "explanation": f"Explains item {i}."} for i in range(n_items)],
                }
                for lesson in range(n_lessons)
            ],
        }
    )


def test_seed_loads_all_content(db: Session):
    content = load_content()
    counts = seed(db, content)
    assert count(db, Language) == counts["languages"] == 4
    assert count(db, Lesson) == counts["lessons"]
    assert count(db, LessonItem) == counts["items"]


def test_seed_twice_changes_nothing(db: Session):
    content = load_content()
    seed(db, content)
    before = (ids(db, Language), ids(db, Lesson), ids(db, LessonItem))
    seed(db, content)
    assert (ids(db, Language), ids(db, Lesson), ids(db, LessonItem)) == before


def test_seed_updates_in_place_and_removes_deleted_content(db: Session):
    seed(db, [small_language(n_items=10, n_lessons=2)])
    lesson_ids = ids(db, Lesson)

    changed = small_language(n_items=8, n_lessons=1)
    changed.lessons[0].title = "Renamed"
    changed.lessons[0].items[0].text = "new text"
    seed(db, [changed])
    db.expire_all()

    lesson = db.scalars(select(Lesson)).one()
    assert lesson.id == lesson_ids[0]  # same row, updated
    assert lesson.title == "Renamed"
    assert [item.text for item in lesson.items][:2] == ["new text", "item 1"]
    assert len(lesson.items) == 8
