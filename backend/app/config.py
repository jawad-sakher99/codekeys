from functools import lru_cache

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables (and the repo-root .env in local dev)."""

    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    database_url: str = "postgresql+psycopg://codekeys:codekeys@127.0.0.1:5434/codekeys"

    # Signs the login tokens. No default on purpose: the app refuses to start without a real secret.
    # Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"
    jwt_secret: str = Field(min_length=32)
    token_days: int = 7
    # True in production (HTTPS only). False locally because http://localhost is not HTTPS.
    cookie_secure: bool = False
    # Production only: Vercel (the backup site) adds this secret as the x-origin-secret header to every request it
    # proxies. A request with it came through Vercel, so Vercel's visitor-IP header can be trusted (auth._client_ip).
    origin_secret: str = ""
    # Render sets RENDER=true in every service. Behind Render's edge (Cloudflare), CF-Connecting-IP is the visitor's
    # address: the edge sets it and refuses requests that try to send their own.
    render: bool = False
    # the built frontend (Vite's dist/) that app.site serves; copied here by the Dockerfile
    static_dir: str = "static"

    @field_validator("origin_secret")
    @classmethod
    def _strong_if_set(cls, value: str) -> str:
        if value and len(value) < 32:
            raise ValueError("ORIGIN_SECRET must be at least 32 characters (or empty to turn the check off)")
        return value

    @model_validator(mode="after")
    def _production_needs_origin_secret(self) -> "Settings":
        # fail closed: an HTTPS deploy without the secret would be reachable directly and share one rate limit
        if self.cookie_secure and not self.origin_secret:
            raise ValueError("COOKIE_SECURE=true (production) needs ORIGIN_SECRET: see docs/DEPLOY.md")
        return self

    @field_validator("database_url")
    @classmethod
    def _use_psycopg3(cls, value: str) -> str:
        # hosts like Neon give "postgresql://..."; SQLAlchemy would then look for psycopg2, we use psycopg 3
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value.removeprefix(prefix)
        return value

    @field_validator("jwt_secret")
    @classmethod
    def _not_the_placeholder(cls, value: str) -> str:
        if value.startswith("replace-me"):
            raise ValueError("JWT_SECRET is still the placeholder from .env.example: generate a real one")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
