"""Every API route answers 401 to a guest, except a short public list (what guests get there: test_guest.py)."""

import re

import pytest
from fastapi.testclient import TestClient

from app.main import app

PUBLIC = {
    ("POST", "/auth/register"),
    ("POST", "/auth/login"),
    ("POST", "/auth/logout"),
    ("GET", "/auth/me"),  # answers 401 itself: that is how the app learns it has a guest
    ("GET", "/health"),
    ("GET", "/about"),
    ("POST", "/feedback"),
    # guest mode: the free language only, and the read-only leaderboard
    ("GET", "/languages"),
    ("GET", "/languages/{slug}/lessons"),
    ("GET", "/languages/{slug}/test"),
    ("GET", "/lessons/{lesson_id}"),
    ("GET", "/leaderboard/{slug}"),
}

# from the OpenAPI schema: it lists every route, also those inside included routers (app.routes nests them)
ROUTES = sorted((method.upper(), path) for path, ops in app.openapi()["paths"].items() for method in ops)


def test_the_public_list_is_exactly_what_we_mean():
    # adding a public route must be a conscious change here, never a side effect
    assert set(ROUTES) >= PUBLIC
    assert len(ROUTES) - len(PUBLIC) >= 12


@pytest.mark.parametrize(("method", "path"), [r for r in ROUTES if r not in PUBLIC])
def test_guests_get_401(client: TestClient, method: str, path: str):
    url = re.sub(r"\{[^}]+\}", "1", path)  # any id or slug: the login check runs first
    response = client.request(method, url, json={})
    assert response.status_code == 401, response.text
    assert response.json() == {"detail": "Not logged in"}


def test_guests_still_reach_the_public_routes(client: TestClient):
    assert client.get("/health").status_code == 200
    assert client.get("/about").status_code == 200
    assert client.post("/feedback", json={"message": "hi"}).status_code == 204
    assert client.get("/auth/me").status_code == 401
