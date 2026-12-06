from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app

client = TestClient(app)


def test_health_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_allows_frontend_origin():
    response = client.get("/health", headers={"Origin": "http://localhost:5175"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:5175"


def test_cors_origins_are_split_and_trimmed():
    settings = Settings(cors_origins="http://a.test, http://b.test ,")
    assert settings.cors_origin_list == ["http://a.test", "http://b.test"]


def test_cors_rejects_unknown_origin():
    response = client.get("/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers


def test_cors_preflight_allows_only_used_methods():
    headers = {"Origin": "http://localhost:5175", "Access-Control-Request-Method": "DELETE"}
    assert client.options("/health", headers=headers).status_code == 400
