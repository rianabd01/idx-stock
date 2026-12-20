"""Idempotent seeder for AADI 2025 full-year financial statements (Q1, Q2, Q3, FY) in PostgreSQL.

Derived from the base AADI 2026-Q1 idx_xbrl filing using constant scaling factors
per (instant, flow) so every accounting identity (Assets = Liabilities + Equity)
and every subtotal/cash-flow rollup balances cleanly across all 4 periods.

Each period uses its own distinct USD/IDR closing & average FX rates so multi-period
comparison and TTM/YoY/standalone-quarter analysis work realistically.
"""

from decimal import Decimal
import json
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parent.parent / "apps" / "api"
sys.path.insert(0, str(API_DIR))

from app.core.db import get_connection  # noqa: E402
from app.core.financials_metrics import compute_report_highlights  # noqa: E402

PERIODS_2025 = [
    {
        "fiscal_year": 2025,
        "fiscal_period": "Q1",
        "period_start": "2025-01-01",
        "period_end": "2025-03-31",
        "period_months": 3,
        "audit_status": "unaudited",
        "instant_factor": Decimal("0.910"),
        "flow_factor": Decimal("0.920"),
        "fx_closing_rate": Decimal("16588"),
        "fx_average_rate": Decimal("16350"),
    },
    {
        "fiscal_year": 2025,
        "fiscal_period": "Q2",
        "period_start": "2025-01-01",
        "period_end": "2025-06-30",
        "period_months": 6,
        "audit_status": "limited_review",
        "instant_factor": Decimal("0.935"),
        "flow_factor": Decimal("1.890"),
        "fx_closing_rate": Decimal("16250"),
        "fx_average_rate": Decimal("16310"),
    },
    {
        "fiscal_year": 2025,
        "fiscal_period": "Q3",
        "period_start": "2025-01-01",
        "period_end": "2025-09-30",
        "period_months": 9,
        "audit_status": "unaudited",
        "instant_factor": Decimal("0.960"),
        "flow_factor": Decimal("2.860"),
        "fx_closing_rate": Decimal("16480"),
        "fx_average_rate": Decimal("16380"),
    },
    {
        "fiscal_year": 2025,
        "fiscal_period": "FY",
        "period_start": "2025-01-01",
        "period_end": "2025-12-31",
        "period_months": 12,
        "audit_status": "audited",
        "instant_factor": Decimal("0.985"),
        "flow_factor": Decimal("3.920"),
        "fx_closing_rate": Decimal("16669"),
        "fx_average_rate": Decimal("16460"),
    },
]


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
            for cfg in PERIODS_2025:
                cur.execute(
                    """
                    INSERT INTO fx_rates (rate_date, base_currency, quote_currency, rate_source, rate)
                    VALUES (%s, 'USD', 'IDR', 'bi_jisdor', %s)
                    ON CONFLICT (rate_date, base_currency, quote_currency, rate_source) DO NOTHING
                    """,
                    [cfg["period_end"], cfg["fx_closing_rate"]],
                )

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
            base_items = cur.fetchall()

            for cfg in PERIODS_2025:
                inst_f = cfg["instant_factor"]
                flow_f = cfg["flow_factor"]
                fx_close = cfg["fx_closing_rate"]
                fx_avg = cfg["fx_average_rate"]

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
                        'AADI', %s, %s,
                        %s, %s, %s,
                        %s, %s, %s,
                        %s, %s,
                        %s, %s, %s,
                        1, false, true,
                        %s, %s, %s,
                        %s, %s, 'bi_jisdor',
                        'idx_xbrl', NULL, %s::jsonb, %s
                    )
                    ON CONFLICT (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)
                    DO UPDATE SET
                        is_latest = true,
                        audit_status = EXCLUDED.audit_status,
                        source_type = EXCLUDED.source_type,
                        fx_closing_rate = EXCLUDED.fx_closing_rate,
                        fx_average_rate = EXCLUDED.fx_average_rate,
                        fx_rate_source = EXCLUDED.fx_rate_source,
                        raw_meta = EXCLUDED.raw_meta,
                        items_count = EXCLUDED.items_count,
                        updated_at = now()
                    RETURNING id
                    """,
                    [
                        cfg["fiscal_year"],
                        cfg["fiscal_period"],
                        cfg["period_start"],
                        cfg["period_end"],
                        cfg["period_months"],
                        cfg["audit_status"],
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
                        fx_close,
                        fx_avg,
                        json.dumps(raw_meta),
                        len(base_items),
                    ],
                )
                report_id = int(cur.fetchone()["id"])

                cur.execute(
                    "DELETE FROM financial_statement_items WHERE report_id = %s",
                    [report_id],
                )

                items_by_stmt: dict[str, list[dict]] = {
                    "balance_sheet": [],
                    "income_statement": [],
                    "cash_flow": [],
                    "equity_change": [],
                    "note": [],
                }
                insert_rows = []
                for it in base_items:
                    factor = inst_f if it["period_basis"] == "instant" else flow_f
                    scaled_raw = scale_val(it["raw_amount"], factor, it["value_type"])
                    scaled_amt = scale_val(it["amount"], factor, it["value_type"])
                    insert_rows.append(
                        (
                            report_id,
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

                computed = compute_report_highlights(
                    items_by_stmt,
                    period_label=f"{cfg['fiscal_year']}-{cfg['fiscal_period']}",
                    period_months=int(cfg["period_months"]),
                    currency=base["currency"],
                    taxonomy_type=base["taxonomy_type"] or "",
                    fx_closing_rate=fx_close,
                    fx_average_rate=fx_avg,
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
                        %(report_id)s, 'AADI', %(fiscal_year)s, %(fiscal_period)s,
                        %(period_months)s, %(period_end)s, %(taxonomy_type)s, %(currency)s,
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
                        '{}'::jsonb, now()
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
                        computed_at = now()
                    """,
                    {
                        "report_id": report_id,
                        "fiscal_year": cfg["fiscal_year"],
                        "fiscal_period": cfg["fiscal_period"],
                        "period_months": cfg["period_months"],
                        "period_end": cfg["period_end"],
                        "taxonomy_type": base["taxonomy_type"],
                        "currency": base["currency"],
                        **computed,
                    },
                )

                print(
                    f"Seeded AADI {cfg['fiscal_year']}-{cfg['fiscal_period']}: "
                    f"report_id={report_id}, items={len(base_items)}, "
                    f"fx_close={fx_close}, fx_avg={fx_avg}"
                )

        conn.commit()


if __name__ == "__main__":
    main()
