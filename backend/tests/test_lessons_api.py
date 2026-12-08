import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.seed.schema import LanguageIn
from app.seed.seed import seed

pytestmark = pytest.mark.usefixtures("member")


def language(slug: str, position: int, n_lessons: int) -> LanguageIn:
    return LanguageIn.model_validate(
        {
            "slug": slug,
            "name": slug.title(),
            "position": position,
            "lessons": [
                {
                    "level": min(n + 1, 4),
                    "key": f"{slug}-{n + 1}",
                    "title": f"{slug} {n + 1}",
                    "items": [{"text": f"{slug} {i}", "explanation": f"Explains {slug} {i}."} for i in range(8 + n)],
                }
                for n in range(n_lessons)
            ],
        }
    )


@pytest.fixture
def seeded(db: Session) -> None:
    # inserted out of order on purpose: the API must sort by position
    seed(db, [language("beta", 2, 1), language("alpha", 1, 3)])


def test_list_languages_in_order_with_counts(client: TestClient, seeded):
    assert client.get("/languages").json() == [
        {"slug": "alpha", "name": "Alpha", "lesson_count": 3},
        {"slug": "beta", "name": "Beta", "lesson_count": 1},
    ]


def test_list_lessons_of_a_language(client: TestClient, seeded):
    lessons = client.get("/languages/alpha/lessons").json()
    assert [(l["position"], l["key"], l["level"], l["title"], l["item_count"]) for l in lessons] == [  # noqa: E741
        (1, "alpha-1", 1, "alpha 1", 8),
        (2, "alpha-2", 2, "alpha 2", 9),
        (3, "alpha-3", 3, "alpha 3", 10),
    ]


def test_unknown_language_is_404(client: TestClient, seeded):
    response = client.get("/languages/cobol/lessons")
    assert response.status_code == 404
    assert response.json() == {"detail": "Language not found"}


def test_get_lesson_with_items_and_next_lesson(client: TestClient, seeded):
    first, second, third = client.get("/languages/alpha/lessons").json()
    lesson = client.get(f"/lessons/{first['id']}").json()
    assert lesson["language"] == "alpha"
    assert lesson["title"] == "alpha 1"
    assert lesson["items"][0] == {"text": "alpha 0", "explanation": "Explains alpha 0."}
    assert len(lesson["items"]) == 8
    assert lesson["key"] == "alpha-1"
    assert lesson["next_lesson_id"] == second["id"]
    assert lesson["previous_lesson_key"] is None  # first lesson: always unlocked
    last = client.get(f"/lessons/{third['id']}").json()
    assert last["next_lesson_id"] is None
    assert last["previous_lesson_key"] == "alpha-2"


def test_unknown_lesson_is_404(client: TestClient, seeded):
    assert client.get("/lessons/999999").status_code == 404


def test_non_numeric_lesson_id_is_422(client: TestClient):
    assert client.get("/lessons/abc").status_code == 422
