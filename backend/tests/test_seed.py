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
                    "key": f"demo-{lesson}",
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
    assert count(db, Language) == counts["languages"] == len(content)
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
    changed.lessons[0].level = 2
    changed.lessons[0].items[0].text = "new text"
    seed(db, [changed])
    db.expire_all()

    lesson = db.scalars(select(Lesson)).one()
    assert lesson.id == lesson_ids[0]  # same row, updated
    assert lesson.level == 2
    assert [item.text for item in lesson.items][:2] == ["new text", "item 1"]
    assert len(lesson.items) == 8


def test_inserting_or_reordering_lessons_keeps_each_lesson_on_its_id(db: Session):
    seed(db, [small_language(n_lessons=3)])
    before = {lesson.title: lesson.id for lesson in db.scalars(select(Lesson))}

    changed = small_language(n_lessons=3)
    new = changed.lessons[0].model_copy(update={"key": "demo-inserted", "title": "Inserted"})
    changed.lessons = [changed.lessons[2], new, changed.lessons[0], changed.lessons[1]]
    seed(db, [changed])
    db.expire_all()

    after = {lesson.title: (lesson.id, lesson.position) for lesson in db.scalars(select(Lesson))}
    assert after["Lesson 2"] == (before["Lesson 2"], 1)
    assert after["Lesson 0"] == (before["Lesson 0"], 3)
    assert after["Lesson 1"] == (before["Lesson 1"], 4)
    assert after["Inserted"][0] not in before.values()


def test_renaming_a_lesson_keeps_its_id(db: Session):
    seed(db, [small_language(n_lessons=2)])
    before = {lesson.key: lesson.id for lesson in db.scalars(select(Lesson))}

    renamed = small_language(n_lessons=2)
    renamed.lessons[0].title = "A better title"
    seed(db, [renamed])
    db.expire_all()

    lesson = db.scalars(select(Lesson).where(Lesson.key == "demo-0")).one()
    assert lesson.id == before["demo-0"]
    assert lesson.title == "A better title"
    assert count(db, Lesson) == 2


def test_language_removed_from_content_is_deleted(db: Session):
    other = small_language().model_copy(update={"slug": "other", "position": 98})
    other.lessons = [lesson.model_copy(update={"key": f"other-{i}"}) for i, lesson in enumerate(other.lessons)]
    seed(db, [small_language(), other])
    seed(db, [small_language()])
    assert list(db.scalars(select(Language.slug))) == ["demo"]
    assert count(db, Lesson) == 2
