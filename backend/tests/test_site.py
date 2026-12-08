from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.site import IMMUTABLE, REVALIDATE, SECURITY_HEADERS, create_site

INDEX = "<!doctype html><title>CodeKeys</title>"


@pytest.fixture
def site_client(tmp_path: Path) -> TestClient:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(INDEX)
    (dist / "assets" / "index-abc123.js").write_text("console.log(1)")
    (dist / "favicon.svg").write_text("<svg/>")
    (tmp_path / "secret.txt").write_text("outside the build")
    return TestClient(create_site(dist))


@pytest.mark.parametrize("path", ["/", "/leaderboard", "/lesson/3", "/admin/feedback", "/about"])
def test_pages_get_the_spa_shell_revalidated_with_security_headers(site_client: TestClient, path: str):
    response = site_client.get(path)
    assert (response.status_code, response.text) == (200, INDEX)
    assert response.headers["cache-control"] == REVALIDATE
    for name, value in SECURITY_HEADERS.items():
        assert response.headers[name] == value


def test_head_works_for_pages(site_client: TestClient):
    response = site_client.head("/about")
    assert (response.status_code, response.text) == (200, "")


def test_hashed_assets_are_immutable(site_client: TestClient):
    response = site_client.get("/assets/index-abc123.js")
    assert response.status_code == 200
    assert response.headers["cache-control"] == IMMUTABLE


def test_a_missing_asset_is_404_not_the_shell(site_client: TestClient):
    response = site_client.get("/assets/old-999.js")
    assert response.status_code == 404
    assert response.headers.get("cache-control") != IMMUTABLE


def test_real_files_are_served_first(site_client: TestClient):
    response = site_client.get("/favicon.svg")
    assert response.text == "<svg/>"
    assert response.headers["cache-control"] == REVALIDATE


@pytest.mark.parametrize("path", ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt"])
def test_nothing_outside_the_build_folder(site_client: TestClient, path: str):
    assert "outside the build" not in site_client.get(path).text


def test_the_api_lives_under_api_with_the_same_headers(site_client: TestClient):
    response = site_client.get("/api/health")
    assert response.json() == {"status": "ok"}
    assert response.headers["X-Frame-Options"] == "DENY"
    # the CSRF guard still applies under /api
    assert site_client.post("/api/auth/logout").status_code == 403


def test_without_a_build_pages_are_404(tmp_path: Path):
    client = TestClient(create_site(tmp_path / "missing"))
    assert client.get("/").status_code == 404
    assert client.get("/api/health").status_code == 200
