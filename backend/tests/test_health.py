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


def test_requests_without_the_origin_secret_are_served(client: TestClient, monkeypatch, member):
    # the Render site calls the API directly: the secret only marks requests that came through Vercel
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    assert client.get("/languages").status_code == 200


def req(headers: dict[str, str]) -> SimpleNamespace:
    return SimpleNamespace(headers=headers, client=SimpleNamespace(host="10.0.0.1"))


SPOOFED = {"x-vercel-forwarded-for": "203.0.113.7", "cf-connecting-ip": "198.51.100.9", "x-forwarded-for": "1.2.3.4"}


def test_local_dev_uses_the_direct_peer():
    assert _client_ip(req(SPOOFED)) == "10.0.0.1"


def test_vercels_header_is_trusted_only_with_the_origin_secret(monkeypatch):
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    monkeypatch.setattr(get_settings(), "render", True)
    assert _client_ip(req({**SPOOFED, "x-origin-secret": SECRET})) == "203.0.113.7"
    # without (or with a wrong) secret, x-vercel-forwarded-for may be the visitor's own invention
    assert _client_ip(req({**SPOOFED, "x-origin-secret": "wrong"})) == "198.51.100.9"
    assert _client_ip(req(SPOOFED)) == "198.51.100.9"


def test_on_render_the_edge_header_wins_over_x_forwarded_for(monkeypatch):
    monkeypatch.setattr(get_settings(), "render", True)
    assert _client_ip(req(SPOOFED)) == "198.51.100.9"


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


@pytest.mark.parametrize("header", ["x-vercel-forwarded-for", "cf-connecting-ip"])
@pytest.mark.parametrize("sent", ["203.0.113.7, 198.51.100.1", "not-an-ip", ""])
def test_a_list_or_garbage_in_the_edge_header_is_not_trusted(monkeypatch, caplog, header: str, sent: str):
    monkeypatch.setattr(get_settings(), "origin_secret", SECRET)
    monkeypatch.setattr(get_settings(), "render", True)
    headers = {header: sent} | ({"x-origin-secret": SECRET} if header == "x-vercel-forwarded-for" else {})
    assert _client_ip(req(headers)) == "10.0.0.1"
    assert f"{header} missing or invalid" in caplog.text
    assert "10.0.0.1" not in caplog.text and (not sent or sent not in caplog.text)


def test_a_valid_edge_header_logs_nothing(monkeypatch, caplog):
    monkeypatch.setattr(get_settings(), "render", True)
    assert _client_ip(req({"cf-connecting-ip": "2001:db8::1"})) == "2001:db8::1"
    assert caplog.text == ""
