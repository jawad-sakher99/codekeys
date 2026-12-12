"""Checks the rules from the spec on every content file, so a bad lesson never reaches the app."""

import re
from collections import Counter

import pytest

from app.seed.schema import CONTENT_DIR, LanguageIn, load_content

LANGUAGES = load_content()
# C++ launched with 8 lessons (2 per level); the other languages have 4 or more per level
MIN_LESSONS_PER_LEVEL = {"cpp": 2}

# commands we never teach (spec: no harmful commands)
FORBIDDEN = [
    r"rm\s+-[a-z]*r[a-z]*f?\s+/(\s|$)",  # rm -rf /
    r":\(\)\s*\{",  # fork bomb
    r"push\s+(-f|--force)(\s|$).*\bmain\b",  # force-push to main
    r"push\s+.*\bmain\b.*\s(-f|--force)(\s|$)",
    r"\bmkfs\b",
    r"dd\s+if=.*of=/dev/",
    r"chmod\s+-R\s+777\s+/",
]


@pytest.mark.parametrize(
    "bad",
    [
        "sudo rm -rf /",
        ":(){ :|:& };:",
        "git push --force origin main",
        "git push origin main -f",
        "mkfs.ext4 /dev/sda1",
    ],
)
def test_forbidden_patterns_catch_harmful_commands(bad: str):
    assert any(re.search(p, bad) for p in FORBIDDEN)


@pytest.mark.parametrize("ok", ["git push --force-with-lease", "rm -rf node_modules", "git push -u origin main"])
def test_forbidden_patterns_allow_safe_commands(ok: str):
    assert not any(re.search(p, ok) for p in FORBIDDEN)


def test_content_files_exist():
    assert {f.stem for f in CONTENT_DIR.glob("*.json")} == {lang.slug for lang in LANGUAGES}


def test_language_slugs_and_positions_are_unique():
    assert len({lang.slug for lang in LANGUAGES}) == len(LANGUAGES)
    assert len({lang.position for lang in LANGUAGES}) == len(LANGUAGES)


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_enough_lessons_per_level(lang: LanguageIn):
    per_level = Counter(lesson.level for lesson in lang.lessons)
    minimum = MIN_LESSONS_PER_LEVEL.get(lang.slug, 4)
    assert all(per_level[level] >= minimum for level in (1, 2, 3, 4)), per_level


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_lesson_titles_are_unique(lang: LanguageIn):
    titles = [lesson.title for lesson in lang.lessons]
    assert len(set(titles)) == len(titles), [t for t, n in Counter(titles).items() if n > 1]


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_lesson_keys_start_with_the_language_slug(lang: LanguageIn):
    # keys are unique across ALL languages (the seed matches lessons by key); the prefix guarantees it
    assert all(lesson.key.startswith(lang.slug + "-") for lesson in lang.lessons)


def test_lesson_keys_are_unique():
    keys = [lesson.key for lang in LANGUAGES for lesson in lang.lessons]
    assert len(set(keys)) == len(keys), [k for k, n in Counter(keys).items() if n > 1]


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_lessons_go_from_easy_to_hard(lang: LanguageIn):
    levels = [lesson.level for lesson in lang.lessons]
    assert levels == sorted(levels)


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_items_are_typeable(lang: LanguageIn):
    for lesson in lang.lessons:
        texts = [item.text for item in lesson.items]
        assert len(set(texts)) == len(texts), f"duplicate item in {lesson.title}"
        for text in texts:
            assert "\t" not in text, f"tab in {text!r}: indent with spaces"
            assert all(line == line.rstrip() for line in text.split("\n")), f"trailing space in {text!r}"
            assert text == text.strip("\n"), f"leading/trailing newline in {text!r}"
            assert text.isascii(), f"non-ASCII char in {text!r}: hard to type"
            if lesson.level < 4:
                assert "\n" not in text, f"multi-line item {text!r} below level 4"


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_level_four_items_are_multi_line(lang: LanguageIn):
    for lesson in lang.lessons:
        if lesson.level == 4:
            assert all("\n" in item.text for item in lesson.items), lesson.title


@pytest.mark.parametrize("lang", LANGUAGES, ids=lambda lang: lang.slug)
def test_no_harmful_commands(lang: LanguageIn):
    for lesson in lang.lessons:
        for item in lesson.items:
            for pattern in FORBIDDEN:
                assert not re.search(pattern, item.text), f"{item.text!r} matches {pattern}"
