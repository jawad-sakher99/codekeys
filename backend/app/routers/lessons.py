from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.deps import DB
from app.guest import Visitor, require_language
from app.models import Language, Lesson, LessonItem
from app.schemas import ItemOut, LanguageOut, LessonOut, LessonSummary

router = APIRouter(tags=["lessons"])


@router.get("/languages")
def list_languages(db: DB) -> list[LanguageOut]:
    rows = db.execute(
        select(Language.slug, Language.name, func.count(Lesson.id))
        .outerjoin(Lesson)
        .group_by(Language.id)
        .order_by(Language.position)
    )
    return [LanguageOut(slug=slug, name=name, lesson_count=n) for slug, name, n in rows]


@router.get("/languages/{slug}/lessons")
def list_lessons(slug: str, db: DB, user: Visitor) -> list[LessonSummary]:
    require_language(user, slug)
    language_id = db.scalar(select(Language.id).where(Language.slug == slug))
    if language_id is None:
        raise HTTPException(404, "Language not found")
    rows = db.execute(
        select(Lesson, func.count(LessonItem.id))
        .outerjoin(LessonItem)
        .where(Lesson.language_id == language_id)
        .group_by(Lesson.id)
        .order_by(Lesson.position)
    )
    return [
        LessonSummary(id=ls.id, key=ls.key, level=ls.level, position=ls.position, title=ls.title, item_count=n)
        for ls, n in rows
    ]


@router.get("/lessons/{lesson_id}")
def get_lesson(lesson_id: int, db: DB, user: Visitor) -> LessonOut:
    lesson = db.scalar(
        select(Lesson).where(Lesson.id == lesson_id).options(selectinload(Lesson.items), selectinload(Lesson.language))
    )
    if lesson is None:
        raise HTTPException(404, "Lesson not found")
    require_language(user, lesson.language.slug)
    same_language = Lesson.language_id == lesson.language_id
    next_id = db.scalar(
        select(Lesson.id).where(same_language, Lesson.position > lesson.position).order_by(Lesson.position).limit(1)
    )
    # the previous lesson's key: the frontend unlocks this lesson once that one is passed
    previous_key = db.scalar(
        select(Lesson.key)
        .where(same_language, Lesson.position < lesson.position)
        .order_by(Lesson.position.desc())
        .limit(1)
    )
    return LessonOut(
        id=lesson.id,
        key=lesson.key,
        language=lesson.language.slug,
        level=lesson.level,
        position=lesson.position,
        title=lesson.title,
        items=[ItemOut(text=i.text, explanation=i.explanation) for i in lesson.items],
        next_lesson_id=next_id,
        previous_lesson_key=previous_key,
    )
