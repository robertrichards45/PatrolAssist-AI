"""Daily AI token use per model (owner spending view, daily budget cutoff).

Revision ID: b7d2e41f9a10
Revises: 8ce8e70b131a
"""
from alembic import op
import sqlalchemy as sa

revision = "b7d2e41f9a10"
down_revision = "8ce8e70b131a"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "ai_spend",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("model", sa.String(80), nullable=False),
        sa.Column("requests", sa.Integer(), nullable=False),
        sa.Column("input_tokens", sa.Integer(), nullable=False),
        sa.Column("output_tokens", sa.Integer(), nullable=False),
        sa.UniqueConstraint("day", "model"),
    )
    op.create_index("ix_ai_spend_day", "ai_spend", ["day"])


def downgrade():
    op.drop_index("ix_ai_spend_day", table_name="ai_spend")
    op.drop_table("ai_spend")
