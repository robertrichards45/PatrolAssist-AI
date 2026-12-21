"""Add privacy-minimized diagnostic_incidents table.

Revision ID: c4e9b2a10f12
Revises: b7d2e41f9a10
Create Date: 2026-12-20 20:35:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "c4e9b2a10f12"
down_revision: Union[str, Sequence[str], None] = "b7d2e41f9a10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "diagnostic_incidents",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("fingerprint", sa.String(length=120), nullable=False),
        sa.Column("subsystem", sa.String(length=40), nullable=False),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("code", sa.String(length=120), nullable=False),
        sa.Column("severity", sa.String(length=4), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("occurrences", sa.Integer(), nullable=False),
        sa.Column("recovery_action", sa.String(length=120), nullable=False),
        sa.Column("app_version", sa.String(length=24), nullable=False),
        sa.Column("first_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_diagnostic_incidents_fingerprint"), "diagnostic_incidents", ["fingerprint"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_diagnostic_incidents_fingerprint"), table_name="diagnostic_incidents")
    op.drop_table("diagnostic_incidents")
