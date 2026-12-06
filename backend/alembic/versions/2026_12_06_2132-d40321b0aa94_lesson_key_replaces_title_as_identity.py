"""lesson key replaces title as identity

Revision ID: d40321b0aa94
Revises: 8668a6e64d63
Create Date: 2026-12-06 21:32:19.469814

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd40321b0aa94'
down_revision: Union[str, Sequence[str], None] = '8668a6e64d63'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("lessons", sa.Column("key", sa.String(length=64), nullable=True))
    # Rows that already exist get a placeholder key; the next seed replaces such lessons with the real ones.
    op.execute("UPDATE lessons SET key = 'lesson-' || id")
    op.alter_column("lessons", "key", nullable=False)
    op.create_unique_constraint("lessons_key_key", "lessons", ["key"])
    op.drop_constraint("uq_lessons_language_id_title", "lessons", type_="unique")


def downgrade() -> None:
    """Downgrade schema."""
    op.create_unique_constraint("uq_lessons_language_id_title", "lessons", ["language_id", "title"])
    op.drop_constraint("lessons_key_key", "lessons", type_="unique")
    op.drop_column("lessons", "key")
