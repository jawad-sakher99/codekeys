"""Make an existing user an admin: python -m app.scripts.make_admin <username>

The only way to grant the role: there is no API or UI for it, so a stolen session or an XSS bug cannot create
admins. It runs against DATABASE_URL (the environment variable wins over .env).
"""

import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import User


def make_admin(db: Session, username: str) -> bool:
    """Grant admin to `username` (case-insensitive, like logins). False if there is no such user."""
    user = db.scalar(select(User).where(User.username == username.strip().lower()))
    if user is None:
        return False
    user.is_admin = True
    db.commit()
    return True


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print("usage: python -m app.scripts.make_admin <username>", file=sys.stderr)
        return 2
    with SessionLocal() as db:
        if not make_admin(db, argv[0]):
            print(f"no user named {argv[0]!r}", file=sys.stderr)
            return 1
    print(f"{argv[0]} is now an admin")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
