"""Add financial statements schema with FX rates and taxonomy support.

Revision ID: 20261219_0001
Revises: 20260830_0001
Create Date: 2026-12-19
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261219_0001"
down_revision: str | None = "20260830_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    statements = [
        """
        CREATE TABLE IF NOT EXISTS fx_rates (
            rate_date       date NOT NULL,
            base_currency   text NOT NULL,
            quote_currency  text NOT NULL DEFAULT 'IDR',
            rate_source     text NOT NULL
                            CHECK (rate_source IN ('bi_jisdor', 'bi_tx_mid', 'bi_tx_buy', 'bi_tx_sell', 'filing_disclosed')),
            rate            numeric NOT NULL CHECK (rate > 0),
            raw_meta        jsonb NOT NULL DEFAULT '{}',
            fetched_at      timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (rate_date, base_currency, quote_currency, rate_source)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS financial_reports (
            id                  bigserial PRIMARY KEY,
            ticker              text NOT NULL REFERENCES company_profiles(ticker),
            fiscal_year         integer NOT NULL,
            fiscal_period       text NOT NULL
                                CHECK (fiscal_period IN ('Q1', 'Q2', 'Q3', 'Q4', 'FY')),
            period_start        date,
            period_end          date NOT NULL,
            period_months       integer NOT NULL
                                CHECK (period_months IN (3, 6, 9, 12)),
            audit_status        text NOT NULL DEFAULT 'unaudited'
                                CHECK (audit_status IN ('unaudited', 'limited_review', 'audited')),
            entity_scope        text NOT NULL DEFAULT 'consolidated'
                                CHECK (entity_scope IN ('consolidated', 'parent_only')),
            taxonomy_type       text NOT NULL DEFAULT 'general'
                                CHECK (taxonomy_type IN (
                                    'general',
                                    'property',
                                    'infrastructure',
                                    'financesharia',
                                    'securities',
                                    'insurance',
                                    'cic',
                                    'financing'
                                )),
            is_sharia           boolean NOT NULL DEFAULT false,
            accounting_standard text NOT NULL DEFAULT 'PSAK',
            bs_format           text CHECK (bs_format IN ('classified', 'liquidity', 'kik')),
            is_format           text CHECK (is_format IN ('function', 'nature', 'insurance_117', 'banking', 'kik')),
            cf_format           text CHECK (cf_format IN ('direct', 'indirect')),
            revision_no         integer NOT NULL DEFAULT 1 CHECK (revision_no >= 1),
            is_restated         boolean NOT NULL DEFAULT false,
            is_latest           boolean NOT NULL DEFAULT true,
            currency            text NOT NULL DEFAULT 'IDR',
            functional_currency text NOT NULL DEFAULT 'IDR',
            unit_scale          bigint NOT NULL DEFAULT 1 CHECK (unit_scale > 0),
            fx_closing_rate     numeric CHECK (fx_closing_rate IS NULL OR fx_closing_rate > 0),
            fx_average_rate     numeric CHECK (fx_average_rate IS NULL OR fx_average_rate > 0),
            fx_rate_source      text,
            source_type         text NOT NULL
                                CHECK (source_type IN ('idx_xbrl', 'idx_pdf', 'stockanalysis', 'manual')),
            source_url          text,
            file_hash           text,
            filed_at            timestamptz,
            raw_meta            jsonb NOT NULL DEFAULT '{}',
            created_at          timestamptz NOT NULL DEFAULT now(),
            updated_at          timestamptz NOT NULL DEFAULT now(),
            UNIQUE (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)
        )
        """,
        """
        CREATE UNIQUE INDEX IF NOT EXISTS idx_fin_reports_latest
            ON financial_reports (ticker, fiscal_year, fiscal_period, period_months, entity_scope)
            WHERE is_latest = true
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_reports_ticker_period
            ON financial_reports (ticker, fiscal_year DESC, period_months DESC)
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_reports_taxonomy_period
            ON financial_reports (taxonomy_type, fiscal_year DESC, fiscal_period)
        """,
        """
        CREATE TABLE IF NOT EXISTS financial_accounts (
            code                text PRIMARY KEY,
            statement_type      text NOT NULL
                                CHECK (statement_type IN ('balance_sheet', 'income_statement', 'cash_flow', 'equity_change', 'note')),
            taxonomy_type       text NOT NULL DEFAULT 'general'
                                CHECK (taxonomy_type IN (
                                    'general',
                                    'property',
                                    'infrastructure',
                                    'financesharia',
                                    'securities',
                                    'insurance',
                                    'cic',
                                    'financing'
                                )),
            accounting_standard text NOT NULL DEFAULT 'PSAK',
            label_id            text NOT NULL,
            label_en            text NOT NULL,
            value_type          text NOT NULL DEFAULT 'currency'
                                CHECK (value_type IN ('currency', 'shares', 'per_share', 'percent', 'ratio', 'count')),
            is_instant          boolean NOT NULL DEFAULT false,
            parent_code         text REFERENCES financial_accounts(code),
            normal_sign         smallint NOT NULL DEFAULT 1 CHECK (normal_sign IN (1, -1)),
            sort_order          integer NOT NULL DEFAULT 0
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS financial_account_aliases (
            id                  bigserial PRIMARY KEY,
            source_type         text NOT NULL,
            source_key          text NOT NULL,
            account_code        text NOT NULL REFERENCES financial_accounts(code),
            taxonomy_type       text NOT NULL DEFAULT '',
            accounting_standard text NOT NULL DEFAULT '',
            UNIQUE (source_type, source_key, taxonomy_type, accounting_standard)
        )
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_account_aliases_code
            ON financial_account_aliases (account_code)
        """,
        """
        CREATE TABLE IF NOT EXISTS financial_statement_items (
            id              bigserial PRIMARY KEY,
            report_id       bigint NOT NULL REFERENCES financial_reports(id) ON DELETE CASCADE,
            statement_type  text NOT NULL
                            CHECK (statement_type IN ('balance_sheet', 'income_statement', 'cash_flow', 'equity_change', 'note')),
            section_code    text,
            account_code    text REFERENCES financial_accounts(code),
            raw_key         text NOT NULL DEFAULT '',
            raw_label       text NOT NULL,
            raw_amount      numeric,
            amount          numeric NOT NULL,
            period_basis    text NOT NULL
                            CHECK (period_basis IN ('instant', 'ytd', 'quarter')),
            parent_item_id  bigint REFERENCES financial_statement_items(id) ON DELETE CASCADE,
            sort_order      integer NOT NULL DEFAULT 0,
            is_total        boolean NOT NULL DEFAULT false,
            extra           jsonb NOT NULL DEFAULT '{}',
            UNIQUE (report_id, statement_type, raw_key, period_basis)
        )
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_items_report_stmt
            ON financial_statement_items (report_id, statement_type)
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_items_account
            ON financial_statement_items (account_code)
        """,
        """
        CREATE TABLE IF NOT EXISTS financial_highlights (
            report_id                   bigint PRIMARY KEY REFERENCES financial_reports(id) ON DELETE CASCADE,
            ticker                      text NOT NULL,
            fiscal_year                 integer NOT NULL,
            fiscal_period               text NOT NULL,
            period_months               integer NOT NULL,
            period_end                  date NOT NULL,
            taxonomy_type               text NOT NULL,
            currency                    text NOT NULL,
            revenue                     numeric,
            gross_profit                numeric,
            operating_income            numeric,
            net_income_total            numeric,
            net_income_parent           numeric,
            ebitda                      numeric,
            total_assets                numeric,
            total_liabilities           numeric,
            total_equity_parent         numeric,
            cash_and_equivalents        numeric,
            total_debt                  numeric,
            operating_cash_flow         numeric,
            capex                       numeric,
            free_cash_flow              numeric,
            shares_outstanding          bigint,
            eps_basic                   numeric,
            net_interest_income         numeric,
            total_loans                 numeric,
            total_deposits              numeric,
            npl_gross_pct               numeric,
            nim_pct                     numeric,
            casa_pct                    numeric,
            car_pct                     numeric,
            insurance_service_rev       numeric,
            insurance_service_exp       numeric,
            net_asset_value             numeric,
            units_outstanding           numeric,
            nav_per_unit                numeric,
            revenue_idr                 numeric,
            net_income_parent_idr       numeric,
            total_assets_idr            numeric,
            total_equity_parent_idr     numeric,
            fx_closing_rate_used        numeric,
            fx_average_rate_used        numeric,
            roe_pct                     numeric,
            roa_pct                     numeric,
            npm_pct                     numeric,
            der                         numeric,
            current_ratio               numeric,
            extra_metrics               jsonb NOT NULL DEFAULT '{}',
            computed_at                 timestamptz NOT NULL DEFAULT now()
        )
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_highlights_ticker_period
            ON financial_highlights (ticker, fiscal_year DESC, period_months DESC)
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_highlights_taxonomy_period
            ON financial_highlights (taxonomy_type, fiscal_year DESC, fiscal_period)
        """,
        """
        CREATE TABLE IF NOT EXISTS financial_ingest_logs (
            id                      bigserial PRIMARY KEY,
            report_id               bigint REFERENCES financial_reports(id) ON DELETE SET NULL,
            ticker                  text NOT NULL,
            source_type             text NOT NULL,
            source_url              text,
            status                  text NOT NULL
                                    CHECK (status IN ('fetched', 'parsed', 'mapped', 'failed', 'skipped')),
            unmapped_items_count    integer NOT NULL DEFAULT 0,
            duration_ms             integer,
            error_message           text,
            meta                    jsonb NOT NULL DEFAULT '{}',
            ingested_at             timestamptz NOT NULL DEFAULT now()
        )
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_ingest_logs_ticker_time
            ON financial_ingest_logs (ticker, ingested_at DESC)
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_fin_ingest_logs_status
            ON financial_ingest_logs (status)
        """,
    ]
    for statement in statements:
        op.execute(statement)


def downgrade() -> None:
    for table in (
        "financial_ingest_logs",
        "financial_highlights",
        "financial_statement_items",
        "financial_account_aliases",
        "financial_accounts",
        "financial_reports",
        "fx_rates",
    ):
        op.execute(f"DROP TABLE IF EXISTS {table} CASCADE")
