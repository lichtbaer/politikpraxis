"""Zeitpunkt der E-Mail-Bestätigung an users.

Reine Magic-Link-Konten haben ihre Adresse bereits nachgewiesen und werden
übernommen. Für Konten mit Passwort ist das nicht bekannt, sie bleiben NULL.

Revision ID: 078_user_email_verified_at
Revises: 077_gesetzeskosten_vorzeichen
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "078_user_email_verified_at"
down_revision: Union[str, Sequence[str], None] = "077_gesetzeskosten_vorzeichen"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        "UPDATE users SET email_verified_at = COALESCE(created_at, now()) "
        "WHERE is_active AND password_hash IS NULL"
    )


def downgrade() -> None:
    op.drop_column("users", "email_verified_at")
