from functools import lru_cache

from pydantic import Field, field_validator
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

    @field_validator("jwt_secret")
    @classmethod
    def _not_the_placeholder(cls, value: str) -> str:
        if value.startswith("replace-me"):
            raise ValueError("JWT_SECRET is still the placeholder from .env.example: generate a real one")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
