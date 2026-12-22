import os

# Point the app at the test database BEFORE any app module reads settings.
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://codekeys:codekeys@127.0.0.1:5434/codekeys_test"
)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["COOKIE_SECURE"] = "false"

from collections.abc import Iterator  # noqa: E402
from pathlib import Path  # noqa: E402

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from alembic import command  # noqa: E402
from app.db import engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import (  # noqa: E402
    COOKIE_NAME,
    auth_limiter,
    create_token,
    feedback_limiter,
    feedback_site_limiter,
    guest_limiter,
    ip_limiter,
)

BACKEND_DIR = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session", autouse=True)
def _database() -> None:
    """Create the test database if needed and run the real migrations on it."""
    url = make_url(TEST_DATABASE_URL)
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.execute(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database}).scalar()
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()
    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")


@pytest.fixture
def db() -> Iterator[Session]:
    """A session inside a transaction that is rolled back after the test, so tests never see each other's data."""
    with engine.connect() as conn:
        trans = conn.begin()
        session = Session(bind=conn, join_transaction_mode="create_savepoint", expire_on_commit=False)
        try:
            yield session
        finally:
            session.close()
            trans.rollback()


@pytest.fixture(autouse=True)
def _reset_rate_limit() -> None:
    auth_limiter.reset()
    ip_limiter.reset()
    feedback_limiter.reset()
    feedback_site_limiter.reset()
    guest_limiter.reset()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    # our frontend always sends the CSRF header; tests that check the guard send requests without it
    yield TestClient(app, headers={"X-Requested-With": "codekeys"})
    app.dependency_overrides.clear()


@pytest.fixture
def member(client: TestClient, db: Session) -> User:
    """A logged-in normal user: most of the API needs a login.
    The row is added directly with a session cookie, which skips bcrypt and keeps tests fast."""
    user = User(username="member", email="member@example.com", password_hash="unused")
    db.add(user)
    db.commit()
    client.cookies.set(COOKIE_NAME, create_token(user.id))
    return user
