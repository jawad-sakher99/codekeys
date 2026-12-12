"""Compiles every C++ lesson item with g++ -std=c++17 -fsyntax-only, so no lesson teaches invalid code.

Items are not whole programs, so each one is wrapped in a minimal program first (see `wrap`).
Needs g++: always present on CI (the test fails there if it is missing), skipped on a PC without it.
"""

import os
import re
import shutil
import subprocess

import pytest

from app.seed.schema import load_content

GXX = shutil.which("g++")
pytestmark = pytest.mark.skipif(GXX is None and not os.environ.get("CI"), reason="g++ is not installed")

CPP = next((lang for lang in load_content() if lang.slug == "cpp"), None)
# the symbols lesson teaches single tokens (";", "<<", "{}"), which are not code on their own
ITEMS = [
    (lesson.level, item.text)
    for lesson in (CPP.lessons if CPP else [])
    if lesson.key != "cpp-symbols"
    for item in lesson.items
]

INCLUDES = "".join(f"#include <{h}>\n" for h in ("iostream", "string", "vector", "algorithm", "cmath", "fstream"))
# names the items may use without declaring them; an item that declares the same name shadows these in an inner block
LOCALS = (
    "int x = 0, y = 0, n = 0, i = 0, age = 0, count = 0, total = 0, score = 0; double price = 0, d = 0;\n"
    "bool ok = true; char c = 'a'; std::string s, name; std::vector<int> v; std::vector<std::string> names;\n"
)
# first line of a function definition or prototype: "int add(int a, int b) {", "void f();"
FUNCTION_HEAD = re.compile(r"^[\w:<>&*, ]+ \w+\(.*\)( \{|;)$")


def wrap(level: int, text: str) -> str:
    first = text.split("\n")[0]
    closer = "\n}" if text.endswith("{") else ""
    if text.startswith(("#include", "int main")) or (level == 4 and FUNCTION_HEAD.match(first)):
        return INCLUDES + text + closer  # file level
    if text.startswith("else"):
        body = "if (ok) {}\n" + text + closer
    elif text.startswith("}"):
        body = "if (ok) {\n" + text + closer  # the item's own "}" closes this if
    elif text in ("break;", "continue;"):
        body = "while (true) {\n" + text + "\n}"
    else:
        body = text + closer
    return f"{INCLUDES}int main() {{\n{LOCALS}{{\n{body}\n}}\n}}\n"


def compiles(code: str) -> subprocess.CompletedProcess[str]:
    assert GXX is not None
    return subprocess.run(  # noqa: S603 - fixed argv, our own lesson text on stdin
        [GXX, "-std=c++17", "-fsyntax-only", "-x", "c++", "-"], input=code, text=True, capture_output=True, timeout=60
    )


def test_cpp_content_exists():
    assert CPP is not None and CPP.name == "C++"


@pytest.mark.parametrize(("level", "text"), ITEMS, ids=lambda v: str(v).split("\n")[0][:40])
def test_cpp_item_compiles(level: int, text: str):
    result = compiles(wrap(level, text))
    assert result.returncode == 0, result.stderr


@pytest.mark.parametrize(
    "bad", ["int x = ;", "std::cout << ;", "if (x > 0) {", "int main() {", "for (int i = 0; i < 3 i++) {"]
)
def test_compile_check_rejects_invalid_code(bad: str):
    # wrapped like a real item, except that the closing brace is NOT added for the unclosed ones
    code = f"{INCLUDES}int main() {{\n{LOCALS}{bad}\n}}\n"
    assert compiles(code).returncode != 0
