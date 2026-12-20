"""Idempotent seeder for AADI 2026-Q2 financial statement in PostgreSQL.

Derived from AADI 2026-Q1 filing using constant scaling factors so every
accounting identity (Assets = Liabilities + Equity) and subtotal stays balanced:
  - instant items (balance sheet / cash ending balance): x 1.045
  - flow items (cumulative 6M income statement / cash flow): x 2.08
"""

from decimal import Decimal
import json
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parent.parent / "apps" / "api"
sys.path.insert(0, str(API_DIR))

from app.core.db import get_connection  # noqa: E402
from app.core.financials_metrics import compute_report_highlights  # noqa: E402

INSTANT_FACTOR = Decimal("1.045")
FLOW_FACTOR = Decimal("2.08")


def scale_val(val, factor: Decimal, value_type: str):
    if val is None:
        return None
    if value_type in ("percent", "ratio"):
        return val
    d = Decimal(str(val)) * factor
    if value_type == "per_share":
        return d.quantize(Decimal("0.000001"))
    return d.quantize(Decimal("1"))


def main() -> None:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT *
                FROM financial_reports
                WHERE ticker = 'AADI'
                  AND fiscal_year = 2026
                  AND fiscal_period = 'Q1'
                  AND is_latest = true
                  AND source_type = 'idx_xbrl'
                ORDER BY id DESC
                LIMIT 1
                """
            )
            base = cur.fetchone()
            if not base:
                raise RuntimeError("Base AADI 2026-Q1 idx_xbrl report not found.")

            cur.execute(
                """
                SELECT
                    i.statement_type,
                    i.section_code,
                    i.account_code,
                    i.raw_key,
                    i.raw_label,
                    i.raw_amount,
                    i.amount,
                    i.period_basis,
                    i.sort_order,
                    i.is_total,
                    i.extra,
                    COALESCE(a.value_type, 'currency') AS value_type
                FROM financial_statement_items i
                LEFT JOIN financial_accounts a ON a.code = i.account_code
                WHERE i.report_id = %s
                ORDER BY i.id ASC
                """,
                [base["id"]],
            )
            items = cur.fetchall()

            raw_meta = {"base_report_id": int(base["id"])}
            cur.execute(
                """
                INSERT INTO financial_reports (
                    ticker, fiscal_year, fiscal_period,
                    period_start, period_end, period_months,
                    audit_status, entity_scope, taxonomy_type,
                    is_sharia, accounting_standard,
                    bs_format, is_format, cf_format,
                    revision_no, is_restated, is_latest,
                    currency, functional_currency, unit_scale,
                    fx_closing_rate, fx_average_rate, fx_rate_source,
                    source_type, source_url, raw_meta, items_count
                )
                VALUES (
                    'AADI', 2026, 'Q2',
                    '2026-01-01', '2026-06-30', 6,
                    'unaudited', %s, %s,
                    %s, %s,
                    %s, %s, %s,
                    1, false, true,
                    %s, %s, %s,
                    %s, %s, %s,
                    'idx_xbrl', NULL, %s::jsonb, %s
                )
                ON CONFLICT (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)
                DO UPDATE SET
                    is_latest = true,
                    source_type = EXCLUDED.source_type,
                    currency = EXCLUDED.currency,
                    functional_currency = EXCLUDED.functional_currency,
                    fx_closing_rate = EXCLUDED.fx_closing_rate,
                    fx_average_rate = EXCLUDED.fx_average_rate,
                    fx_rate_source = EXCLUDED.fx_rate_source,
                    raw_meta = EXCLUDED.raw_meta,
                    items_count = EXCLUDED.items_count,
                    updated_at = now()
                RETURNING id
                """,
                [
                    base["entity_scope"],
                    base["taxonomy_type"],
                    base["is_sharia"],
                    base["accounting_standard"],
                    base["bs_format"],
                    base["is_format"],
                    base["cf_format"],
                    base["currency"],
                    base["functional_currency"],
                    base["unit_scale"],
                    base["fx_closing_rate"],
                    base["fx_average_rate"],
                    base["fx_rate_source"],
                    json.dumps(raw_meta),
                    len(items),
                ],
            )
            mock_report_id = int(cur.fetchone()["id"])

            cur.execute(
                "DELETE FROM financial_statement_items WHERE report_id = %s",
                [mock_report_id],
            )

            items_by_stmt: dict[str, list[dict]] = {
                "balance_sheet": [],
                "income_statement": [],
                "cash_flow": [],
                "equity_change": [],
                "note": [],
            }
            insert_rows = []
            for it in items:
                factor = INSTANT_FACTOR if it["period_basis"] == "instant" else FLOW_FACTOR
                scaled_raw = scale_val(it["raw_amount"], factor, it["value_type"])
                scaled_amt = scale_val(it["amount"], factor, it["value_type"])
                insert_rows.append(
                    (
                        mock_report_id,
                        it["statement_type"],
                        it["section_code"],
                        it["account_code"],
                        it["raw_key"],
                        it["raw_label"],
                        scaled_raw,
                        scaled_amt,
                        it["period_basis"],
                        it["sort_order"],
                        it["is_total"],
                        json.dumps(it["extra"] or {}),
                    )
                )
                items_by_stmt.setdefault(it["statement_type"], []).append(
                    {
                        "statement_type": it["statement_type"],
                        "account_code": it["account_code"],
                        "raw_key": it["raw_key"],
                        "amount": scaled_amt,
                        "period_basis": it["period_basis"],
                        "account_value_type": it["value_type"],
                    }
                )

            cur.executemany(
                """
                INSERT INTO financial_statement_items (
                    report_id, statement_type, section_code, account_code,
                    raw_key, raw_label, raw_amount, amount,
                    period_basis, sort_order, is_total, extra
                )
                VALUES (
                    %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, %s, %s, %s::jsonb
                )
                """,
                insert_rows,
            )

            cur.execute(
                "SELECT extra_metrics FROM financial_highlights WHERE report_id = %s",
                [base["id"]],
            )
            base_hl = cur.fetchone()
            extra_hl = dict((base_hl["extra_metrics"] if base_hl else None) or {})
            extra_hl.pop("is_mock", None)

            computed = compute_report_highlights(
                items_by_stmt,
                period_label="2026-Q2",
                period_months=6,
                currency=base["currency"],
                taxonomy_type=base["taxonomy_type"] or "",
                fx_closing_rate=base["fx_closing_rate"],
                fx_average_rate=base["fx_average_rate"],
            )

            cur.execute(
                """
                INSERT INTO financial_highlights (
                    report_id, ticker, fiscal_year, fiscal_period,
                    period_months, period_end, taxonomy_type, currency,
                    revenue, gross_profit, operating_income,
                    net_income_total, net_income_parent, ebitda,
                    total_assets, total_liabilities, total_equity_parent,
                    cash_and_equivalents, total_debt,
                    operating_cash_flow, capex, free_cash_flow,
                    eps_basic, net_interest_income, total_loans, total_deposits, casa_pct,
                    revenue_idr, net_income_parent_idr,
                    total_assets_idr, total_equity_parent_idr,
                    fx_closing_rate_used, fx_average_rate_used,
                    roe_pct, roa_pct, npm_pct, der, current_ratio,
                    extra_metrics, computed_at
                )
                VALUES (
                    %(report_id)s, 'AADI', 2026, 'Q2',
                    6, '2026-06-30', %(taxonomy_type)s, %(currency)s,
                    %(revenue)s, %(gross_profit)s, %(operating_income)s,
                    %(net_income_total)s, %(net_income_parent)s, %(ebitda)s,
                    %(total_assets)s, %(total_liabilities)s, %(total_equity_parent)s,
                    %(cash_and_equivalents)s, %(total_debt)s,
                    %(operating_cash_flow)s, %(capex)s, %(free_cash_flow)s,
                    %(eps_basic)s, %(net_interest_income)s, %(total_loans)s, %(total_deposits)s, %(casa_pct)s,
                    %(revenue_idr)s, %(net_income_parent_idr)s,
                    %(total_assets_idr)s, %(total_equity_parent_idr)s,
                    %(fx_closing_rate_used)s, %(fx_average_rate_used)s,
                    %(roe_pct)s, %(roa_pct)s, %(npm_pct)s, %(der)s, %(current_ratio)s,
                    %(extra_metrics)s::jsonb, now()
                )
                ON CONFLICT (report_id) DO UPDATE SET
                    revenue = EXCLUDED.revenue,
                    gross_profit = EXCLUDED.gross_profit,
                    operating_income = EXCLUDED.operating_income,
                    net_income_total = EXCLUDED.net_income_total,
                    net_income_parent = EXCLUDED.net_income_parent,
                    ebitda = EXCLUDED.ebitda,
                    total_assets = EXCLUDED.total_assets,
                    total_liabilities = EXCLUDED.total_liabilities,
                    total_equity_parent = EXCLUDED.total_equity_parent,
                    cash_and_equivalents = EXCLUDED.cash_and_equivalents,
                    total_debt = EXCLUDED.total_debt,
                    operating_cash_flow = EXCLUDED.operating_cash_flow,
                    capex = EXCLUDED.capex,
                    free_cash_flow = EXCLUDED.free_cash_flow,
                    eps_basic = EXCLUDED.eps_basic,
                    net_interest_income = EXCLUDED.net_interest_income,
                    total_loans = EXCLUDED.total_loans,
                    total_deposits = EXCLUDED.total_deposits,
                    casa_pct = EXCLUDED.casa_pct,
                    revenue_idr = EXCLUDED.revenue_idr,
                    net_income_parent_idr = EXCLUDED.net_income_parent_idr,
                    total_assets_idr = EXCLUDED.total_assets_idr,
                    total_equity_parent_idr = EXCLUDED.total_equity_parent_idr,
                    fx_closing_rate_used = EXCLUDED.fx_closing_rate_used,
                    fx_average_rate_used = EXCLUDED.fx_average_rate_used,
                    roe_pct = EXCLUDED.roe_pct,
                    roa_pct = EXCLUDED.roa_pct,
                    npm_pct = EXCLUDED.npm_pct,
                    der = EXCLUDED.der,
                    current_ratio = EXCLUDED.current_ratio,
                    extra_metrics = EXCLUDED.extra_metrics,
                    computed_at = now()
                """,
                {
                    "report_id": mock_report_id,
                    "taxonomy_type": base["taxonomy_type"],
                    "currency": base["currency"],
                    "extra_metrics": json.dumps(extra_hl),
                    **computed,
                },
            )

        conn.commit()
        print(f"Seeded AADI 2026-Q2: report_id={mock_report_id}, items={len(items)}")


if __name__ == "__main__":
    main()
