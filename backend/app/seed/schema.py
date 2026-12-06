"""Shape of a content file in app/seed/content/<slug>.json. Validated on load, so a broken file fails loudly."""

import json
from pathlib import Path
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

CONTENT_DIR = Path(__file__).parent / "content"

Text = Annotated[str, StringConstraints(min_length=1)]


class ItemIn(BaseModel):
    text: Text
    explanation: Annotated[str, StringConstraints(min_length=10, max_length=160)]


class LessonIn(BaseModel):
    level: int = Field(ge=1, le=4)
    # stable identity of the lesson: never change it once published (attempts point at the lesson's row)
    key: Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=64)]
    title: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    items: list[ItemIn] = Field(min_length=8, max_length=15)


class LanguageIn(BaseModel):
    slug: Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,32}$")]
    name: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    position: int
    lessons: list[LessonIn]


def load_content(directory: Path = CONTENT_DIR) -> list[LanguageIn]:
    files = sorted(directory.glob("*.json"))
    return sorted(
        (LanguageIn.model_validate(json.loads(f.read_text(encoding="utf-8"))) for f in files),
        key=lambda lang: lang.position,
    )
