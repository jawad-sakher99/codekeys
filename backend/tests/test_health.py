import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.main import app

client = TestClient(app)


def test_health_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_post_without_csrf_header_is_rejected():
    response = client.post("/auth/logout")
    assert response.status_code == 403
    assert response.json() == {"detail": "Missing X-Requested-With header"}


def test_post_with_wrong_csrf_value_is_rejected():
    assert client.post("/auth/logout", headers={"X-Requested-With": "XMLHttpRequest"}).status_code == 403


def test_get_needs_no_csrf_header():
    assert client.get("/health").status_code == 200


def test_no_cors_headers_for_other_origins():
    response = client.get("/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers


@pytest.mark.parametrize("secret", ["short", "replace-me-with-a-long-random-secret-from-the-command-above"])
def test_weak_or_placeholder_jwt_secret_is_refused(secret: str):
    with pytest.raises(ValidationError):
        Settings(jwt_secret=secret)
