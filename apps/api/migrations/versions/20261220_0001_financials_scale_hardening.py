"""Harden financial statements schema for 900+ BEI issuers.

Revision ID: 20261220_0001
Revises: 20261219_0002
Create Date: 2026-12-20
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261220_0001"
down_revision: str | None = "20261219_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    statements = [
        # D1: Drop unused self-referencing FK column that causes O(N^2) scans on DELETE
        "ALTER TABLE financial_statement_items DROP COLUMN IF EXISTS parent_item_id",
        # D6: Store denormalized items_count to avoid correlated COUNT(*) on 2.7M rows
        """
        ALTER TABLE financial_reports
            ADD COLUMN IF NOT EXISTS items_count integer NOT NULL DEFAULT 0
            CHECK (items_count >= 0)
        """,
        """
        UPDATE financial_reports r
        SET items_count = COALESCE(
            (SELECT COUNT(*) FROM financial_statement_items i WHERE i.report_id = r.id),
            0
        )
        """,
        # D5: Allow irregular fiscal periods (IPO / year-end change) and validate dates/currency/FX source
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_period_months_check",
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_period_months_check
            CHECK (period_months BETWEEN 1 AND 12)
        """,
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_period_dates_check",
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_period_dates_check
            CHECK (period_start IS NULL OR period_start <= period_end)
        """,
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_currency_check",
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_currency_check
            CHECK (currency ~ '^[A-Z]{3}$')
        """,
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_functional_currency_check",
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_functional_currency_check
            CHECK (functional_currency ~ '^[A-Z]{3}$')
        """,
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_fx_rate_source_check",
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_fx_rate_source_check
            CHECK (
                fx_rate_source IS NULL
                OR fx_rate_source IN ('bi_jisdor', 'bi_tx_mid', 'bi_tx_buy', 'bi_tx_sell', 'filing_disclosed')
            )
        """,
        # D7: Replace redundant/bloated indexes with targeted partial & covering indexes
        "DROP INDEX IF EXISTS idx_fin_items_report_stmt",
        """
        CREATE INDEX IF NOT EXISTS idx_fin_items_report_stmt_id
            ON financial_statement_items (report_id, statement_type, id)
        """,
        "DROP INDEX IF EXISTS idx_fin_items_account",
        """
        CREATE INDEX IF NOT EXISTS idx_fin_items_account
            ON financial_statement_items (account_code)
            WHERE account_code IS NOT NULL
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_reports_official_latest
            ON financial_reports (
                ticker,
                fiscal_year DESC,
                period_months DESC,
                (entity_scope <> 'consolidated'),
                id DESC
            )
            WHERE is_latest = true
              AND source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf')
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_ingest_logs_report_id
            ON financial_ingest_logs (report_id)
            WHERE report_id IS NOT NULL
        """,
    ]
    for stmt in statements:
        op.execute(stmt)


def downgrade() -> None:
    statements = [
        "DROP INDEX IF EXISTS idx_fin_ingest_logs_report_id",
        "DROP INDEX IF EXISTS idx_fin_reports_official_latest",
        "DROP INDEX IF EXISTS idx_fin_items_account",
        """
        CREATE INDEX IF NOT EXISTS idx_fin_items_account
            ON financial_statement_items (account_code)
        """,
        "DROP INDEX IF EXISTS idx_fin_items_report_stmt_id",
        """
        CREATE INDEX IF NOT EXISTS idx_fin_items_report_stmt
            ON financial_statement_items (report_id, statement_type)
        """,
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_fx_rate_source_check",
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_functional_currency_check",
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_currency_check",
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_period_dates_check",
        "ALTER TABLE financial_reports DROP CONSTRAINT IF EXISTS financial_reports_period_months_check",
        """
        ALTER TABLE financial_reports
            ADD CONSTRAINT financial_reports_period_months_check
            CHECK (period_months IN (3, 6, 9, 12))
        """,
        "ALTER TABLE financial_reports DROP COLUMN IF EXISTS items_count",
        """
        ALTER TABLE financial_statement_items
            ADD COLUMN IF NOT EXISTS parent_item_id bigint
            REFERENCES financial_statement_items(id) ON DELETE CASCADE
        """,
    ]
    for stmt in statements:
        op.execute(stmt)
