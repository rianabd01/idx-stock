"""Allow idx_xlsx in financial_reports.source_type CHECK constraint.

Revision ID: 20261219_0002
Revises: 20261219_0001
Create Date: 2026-12-19
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261219_0002"
down_revision: str | None = "20261219_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_source_type_check"
    )
    op.execute(
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_source_type_check
            CHECK (source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf', 'stockanalysis', 'manual'))
        """
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_source_type_check"
    )
    op.execute(
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_source_type_check
            CHECK (source_type IN ('idx_xbrl', 'idx_pdf', 'stockanalysis', 'manual'))
        """
    )
