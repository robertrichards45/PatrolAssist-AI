"""Agency leave category version registry (configuration only).

Revision ID: 8ce8e70b131a
Revises: 4a4760e9070f
"""
from alembic import op
import sqlalchemy as sa

revision = "8ce8e70b131a"
down_revision = "4a4760e9070f"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "leave_category_versions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("org_id", sa.Integer(), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("code", sa.String(60), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(160), nullable=False),
        sa.Column("unit", sa.String(10), nullable=False),
        sa.Column("increment_scaled", sa.String(14), nullable=False),
        sa.Column("balance_bucket", sa.String(60), nullable=False),
        sa.Column("effective", sa.Date(), nullable=False),
        sa.Column("policy_reference", sa.String(300), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("org_id", "code", "version"),
    )
    op.create_index("ix_leave_category_versions_org_id", "leave_category_versions", ["org_id"])


def downgrade():
    op.drop_index("ix_leave_category_versions_org_id", table_name="leave_category_versions")
    op.drop_table("leave_category_versions")
