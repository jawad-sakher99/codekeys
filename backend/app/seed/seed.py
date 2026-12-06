"""Load the lesson content files into the database.

Idempotent: run it as often as you like. The database ends up exactly like the content files.
Languages are matched by slug and lessons by their "key" field, then updated in place, so a lesson keeps its id
when lessons are inserted, reordered or renamed. Changing a key makes it a new lesson.
Items are matched by position: nothing outside the lesson points at them.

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


def _sync_lessons(db: Session, lang: Language, lessons_in: list) -> None:
    # A lesson is identified by its key, not its position or title: inserting, reordering or renaming lessons
    # in a file must never move content under an id that attempts already point at.
    existing = {lesson.key: lesson for lesson in lang.lessons}
    wanted = {lesson_in.key for lesson_in in lessons_in}
    for key, lesson in list(existing.items()):
        if key not in wanted:  # lesson removed from the content file
            db.delete(lesson)
            del existing[key]
        else:
            lesson.position = -lesson.id  # park it, so reordering never collides on unique (language_id, position)
    db.flush()

    for pos, lesson_in in enumerate(lessons_in, start=1):
        lesson = existing.get(lesson_in.key) or Lesson(language=lang, key=lesson_in.key)
        lesson.position = pos
        lesson.level = lesson_in.level
        lesson.title = lesson_in.title
        db.add(lesson)
        _sync_items(db, lesson, lesson_in.items)


def seed(db: Session, languages: list[LanguageIn]) -> dict[str, int]:
    for lang_in in languages:
        lang = db.scalar(select(Language).where(Language.slug == lang_in.slug)) or Language(slug=lang_in.slug)
        lang.name = lang_in.name
        lang.position = lang_in.position
        db.add(lang)
        db.flush()
        _sync_lessons(db, lang, lang_in.lessons)

    # languages whose content file was removed or renamed (cascade removes their lessons and items)
    slugs = [lang_in.slug for lang_in in languages]
    for stale in db.scalars(select(Language).where(Language.slug.not_in(slugs))):
        db.delete(stale)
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
