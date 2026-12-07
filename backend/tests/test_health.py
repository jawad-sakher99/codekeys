from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings, get_settings
from app.main import app
from app.routers.auth import _client_ip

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


SECRET = "s" * 64


def test_with_an_origin_secret_only_requests_from_vercel_get_through(client: TestClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    assert client.get("/languages").status_code == 404  # straight to the API, skipping Vercel
    assert client.get("/languages", headers={"x-origin-secret": "wrong"}).status_code == 404
    assert client.get("/languages", headers={"x-origin-secret": SECRET}).status_code == 200
    assert client.get("/health").status_code == 200  # the host's health check needs no secret


def test_client_ip_trusts_vercels_header_only_behind_vercel(monkeypatch):
    headers = {"x-vercel-forwarded-for": "203.0.113.7", "x-real-ip": "10.9.9.9"}
    request = SimpleNamespace(headers=headers, client=SimpleNamespace(host="10.0.0.1"))
    assert _client_ip(request) == "10.0.0.1"  # no origin secret: anyone could have sent the header
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    assert _client_ip(request) == "203.0.113.7"


@pytest.mark.parametrize("url", ["postgresql://u:p@db.neon.tech/app?sslmode=require", "postgres://u:p@h/app"])
def test_plain_postgres_urls_use_psycopg3(url: str):
    settings = Settings(database_url=url, jwt_secret="k" * 40)
    assert settings.database_url.startswith("postgresql+psycopg://")
    assert settings.database_url.endswith(url.split("://", 1)[1])


def test_a_short_origin_secret_is_refused():
    with pytest.raises(ValidationError):
        Settings(jwt_secret="k" * 40, origin_secret="too-short")


def test_production_refuses_to_start_without_an_origin_secret():
    with pytest.raises(ValidationError, match="ORIGIN_SECRET"):
        Settings(jwt_secret="k" * 40, cookie_secure=True, origin_secret="")
    assert Settings(jwt_secret="k" * 40, cookie_secure=True, origin_secret="s" * 64).origin_secret


@pytest.mark.parametrize("sent", ["203.0.113.7, 198.51.100.1", "not-an-ip", ""])
def test_a_list_or_garbage_in_vercels_ip_header_is_not_trusted(monkeypatch, caplog, sent: str):
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    request = SimpleNamespace(headers={"x-vercel-forwarded-for": sent}, client=SimpleNamespace(host="10.0.0.1"))
    assert _client_ip(request) == "10.0.0.1"
    assert "x-vercel-forwarded-for missing or invalid" in caplog.text
    assert "10.0.0.1" not in caplog.text and (not sent or sent not in caplog.text)


def test_a_valid_vercel_ip_header_logs_nothing(monkeypatch, caplog):
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    request = SimpleNamespace(
        headers={"x-vercel-forwarded-for": "203.0.113.7"}, client=SimpleNamespace(host="10.0.0.1")
    )
    assert _client_ip(request) == "203.0.113.7"
    assert caplog.text == ""
