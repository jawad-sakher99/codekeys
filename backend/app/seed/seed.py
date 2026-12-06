"""Load the lesson content files into the database.

Idempotent: run it as often as you like. Rows are matched by natural keys (language slug, lesson position,
item position) and updated in place, so their ids stay stable for anything that points at them.

Run from backend/:  python -m app.seed.seed
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Language, Lesson, LessonItem
from app.seed.schema import LanguageIn, load_content


def _sync_items(db: Session, lesson: Lesson, items_in: list) -> None:
    existing = {item.position: item for item in lesson.items}
    for pos, item_in in enumerate(items_in, start=1):
        item = existing.pop(pos, None) or LessonItem(lesson=lesson, position=pos)
        item.text = item_in.text
        item.explanation = item_in.explanation
        db.add(item)
    for leftover in existing.values():  # items removed from the content file
        db.delete(leftover)


def seed(db: Session, languages: list[LanguageIn]) -> dict[str, int]:
    for lang_in in languages:
        lang = db.scalar(select(Language).where(Language.slug == lang_in.slug)) or Language(slug=lang_in.slug)
        lang.name = lang_in.name
        lang.position = lang_in.position
        db.add(lang)
        db.flush()

        existing = {lesson.position: lesson for lesson in lang.lessons}
        for pos, lesson_in in enumerate(lang_in.lessons, start=1):
            lesson = existing.pop(pos, None) or Lesson(language=lang, position=pos)
            lesson.level = lesson_in.level
            lesson.title = lesson_in.title
            db.add(lesson)
            db.flush()
            _sync_items(db, lesson, lesson_in.items)
        for leftover in existing.values():  # lessons removed from the content file
            db.delete(leftover)
    db.flush()
    return {
        "languages": len(languages),
        "lessons": sum(len(lang.lessons) for lang in languages),
        "items": sum(len(lesson.items) for lang in languages for lesson in lang.lessons),
    }


def main() -> None:
    with SessionLocal() as db:
        counts = seed(db, load_content())
        db.commit()
    print(f"Seeded {counts['languages']} languages, {counts['lessons']} lessons, {counts['items']} items.")


if __name__ == "__main__":
    main()
