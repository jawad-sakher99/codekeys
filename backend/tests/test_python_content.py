"""Parses every Python lesson item, so no lesson teaches invalid syntax."""

import textwrap

import pytest

from app.seed.schema import load_content

PYTHON = next(lang for lang in load_content() if lang.slug == "python")
ITEMS = [(lesson.level, item.text) for lesson in PYTHON.lessons if lesson.level >= 2 for item in lesson.items]


def as_module(level: int, text: str) -> str:
    """Single lines (levels 2-3) may be a block header or a return, so wrap them in a function body."""
    if level == 4:
        return text
    body = text + "\n    pass" if text.endswith(":") else text
    if text.startswith(("elif", "else")):
        body = "if x:\n    pass\n" + body
    return "async def _wrapper():\n" + textwrap.indent(body, "    ")


@pytest.mark.parametrize(("level", "text"), ITEMS, ids=lambda v: str(v).split("\n")[0][:40])
def test_python_item_parses(level: int, text: str):
    # compile(), not ast.parse(): it also rejects "break outside loop", misplaced return, etc.
    compile(as_module(level, text), "<item>", "exec")


@pytest.mark.parametrize("bad", ["def f(:", "for x in range(3)", "print('a'", "for x in xs:\n    pass\nbreak"])
def test_parse_check_rejects_invalid_code(bad: str):
    with pytest.raises(SyntaxError):
        compile(as_module(4, bad), "<item>", "exec")
