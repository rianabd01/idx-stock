"""Idempotent backfill script to align PostgreSQL ``financial_highlights``
with ``apps/api/app/core/financials_metrics.py`` (1:1 mirror of FE ``computeMetrics.ts``).

Run from ``apps/api`` so ``.env`` loads ``DATABASE_URL``:
    Set-Location C:\\Users\\Rian\\Documents\\project\\idx-stock\\apps\\api
    python ..\\..\\fs_feature\\backfill_highlights.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

API_DIR = Path(__file__).resolve().parent.parent / "apps" / "api"
sys.path.insert(0, str(API_DIR))

from app.core.db import get_connection  # noqa: E402
from app.core.financials_metrics import compute_report_highlights  # noqa: E402


def main() -> None:
    updated = 0
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    r.id,
                    r.ticker,
                    r.fiscal_year,
                    r.fiscal_period,
                    r.period_months,
                    r.period_end,
                    r.taxonomy_type,
                    r.currency,
                    r.fx_closing_rate,
                    r.fx_average_rate,
                    h.fx_closing_rate_used AS hl_fx_closing_rate_used,
                    h.fx_average_rate_used AS hl_fx_average_rate_used,
                    h.shares_outstanding AS hl_shares_outstanding,
                    h.npl_gross_pct AS hl_npl_gross_pct,
                    h.nim_pct AS hl_nim_pct,
                    h.car_pct AS hl_car_pct,
                    h.insurance_service_rev AS hl_insurance_service_rev,
                    h.insurance_service_exp AS hl_insurance_service_exp,
                    h.net_asset_value AS hl_net_asset_value,
                    h.units_outstanding AS hl_units_outstanding,
                    h.nav_per_unit AS hl_nav_per_unit,
                    h.extra_metrics AS hl_extra_metrics
                FROM financial_reports r
                LEFT JOIN financial_highlights h ON h.report_id = r.id
                WHERE r.is_latest = true
                  AND r.source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf')
                ORDER BY r.ticker ASC, r.fiscal_year DESC, r.period_months DESC
                """
            )
            reports = cur.fetchall()

            for rep in reports:
                report_id = int(rep["id"])
                cur.execute(
                    """
                    SELECT
                        i.statement_type,
                        i.account_code,
                        i.raw_key,
                        i.amount,
                        i.period_basis,
                        a.value_type AS account_value_type
                    FROM financial_statement_items i
                    LEFT JOIN financial_accounts a ON a.code = i.account_code
                    WHERE i.report_id = %s
                    ORDER BY i.statement_type, i.id
                    """,
                    [report_id],
                )
                items_by_stmt: dict[str, list[dict[str, Any]]] = {
                    "balance_sheet": [],
                    "income_statement": [],
                    "cash_flow": [],
                    "equity_change": [],
                    "note": [],
                }
                for row in cur.fetchall():
                    items_by_stmt.setdefault(row["statement_type"], []).append(row)

                is_idr = (rep["currency"] or "").upper() == "IDR"
                fx_close = (
                    1
                    if is_idr
                    else (
                        rep["fx_closing_rate"]
                        if rep["fx_closing_rate"] is not None
                        else rep["hl_fx_closing_rate_used"]
                    )
                )
                fx_avg = (
                    1
                    if is_idr
                    else (
                        rep["fx_average_rate"]
                        if rep["fx_average_rate"] is not None
                        else rep["hl_fx_average_rate_used"]
                    )
                )

                period_label = f"{rep['fiscal_year']}-{rep['fiscal_period']}"
                computed = compute_report_highlights(
                    items_by_stmt,
                    period_label=period_label,
                    period_months=int(rep["period_months"]),
                    currency=rep["currency"],
                    taxonomy_type=rep["taxonomy_type"] or "",
                    fx_closing_rate=fx_close,
                    fx_average_rate=fx_avg,
                )

                extra_metrics = rep["hl_extra_metrics"] if isinstance(rep["hl_extra_metrics"], dict) else {}

                cur.execute(
                    """
                    INSERT INTO financial_highlights (
                        report_id,
                        ticker,
                        fiscal_year,
                        fiscal_period,
                        period_months,
                        period_end,
                        taxonomy_type,
                        currency,
                        revenue,
                        gross_profit,
                        operating_income,
                        net_income_total,
                        net_income_parent,
                        ebitda,
                        total_assets,
                        total_liabilities,
                        total_equity_parent,
                        cash_and_equivalents,
                        total_debt,
                        operating_cash_flow,
                        capex,
                        free_cash_flow,
                        shares_outstanding,
                        eps_basic,
                        net_interest_income,
                        total_loans,
                        total_deposits,
                        npl_gross_pct,
                        nim_pct,
                        casa_pct,
                        car_pct,
                        insurance_service_rev,
                        insurance_service_exp,
                        net_asset_value,
                        units_outstanding,
                        nav_per_unit,
                        revenue_idr,
                        net_income_parent_idr,
                        total_assets_idr,
                        total_equity_parent_idr,
                        fx_closing_rate_used,
                        fx_average_rate_used,
                        roe_pct,
                        roa_pct,
                        npm_pct,
                        der,
                        current_ratio,
                        extra_metrics,
                        computed_at
                    ) VALUES (
                        %(report_id)s,
                        %(ticker)s,
                        %(fiscal_year)s,
                        %(fiscal_period)s,
                        %(period_months)s,
                        %(period_end)s,
                        %(taxonomy_type)s,
                        %(currency)s,
                        %(revenue)s,
                        %(gross_profit)s,
                        %(operating_income)s,
                        %(net_income_total)s,
                        %(net_income_parent)s,
                        %(ebitda)s,
                        %(total_assets)s,
                        %(total_liabilities)s,
                        %(total_equity_parent)s,
                        %(cash_and_equivalents)s,
                        %(total_debt)s,
                        %(operating_cash_flow)s,
                        %(capex)s,
                        %(free_cash_flow)s,
                        %(shares_outstanding)s,
                        %(eps_basic)s,
                        %(net_interest_income)s,
                        %(total_loans)s,
                        %(total_deposits)s,
                        %(npl_gross_pct)s,
                        %(nim_pct)s,
                        %(casa_pct)s,
                        %(car_pct)s,
                        %(insurance_service_rev)s,
                        %(insurance_service_exp)s,
                        %(net_asset_value)s,
                        %(units_outstanding)s,
                        %(nav_per_unit)s,
                        %(revenue_idr)s,
                        %(net_income_parent_idr)s,
                        %(total_assets_idr)s,
                        %(total_equity_parent_idr)s,
                        %(fx_closing_rate_used)s,
                        %(fx_average_rate_used)s,
                        %(roe_pct)s,
                        %(roa_pct)s,
                        %(npm_pct)s,
                        %(der)s,
                        %(current_ratio)s,
                        %(extra_metrics)s::jsonb,
                        NOW()
                    )
                    ON CONFLICT (report_id) DO UPDATE SET
                        ticker = EXCLUDED.ticker,
                        fiscal_year = EXCLUDED.fiscal_year,
                        fiscal_period = EXCLUDED.fiscal_period,
                        period_months = EXCLUDED.period_months,
                        period_end = EXCLUDED.period_end,
                        taxonomy_type = EXCLUDED.taxonomy_type,
                        currency = EXCLUDED.currency,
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
                        shares_outstanding = COALESCE(financial_highlights.shares_outstanding, EXCLUDED.shares_outstanding),
                        eps_basic = EXCLUDED.eps_basic,
                        net_interest_income = EXCLUDED.net_interest_income,
                        total_loans = EXCLUDED.total_loans,
                        total_deposits = EXCLUDED.total_deposits,
                        npl_gross_pct = financial_highlights.npl_gross_pct,
                        nim_pct = financial_highlights.nim_pct,
                        casa_pct = EXCLUDED.casa_pct,
                        car_pct = financial_highlights.car_pct,
                        insurance_service_rev = financial_highlights.insurance_service_rev,
                        insurance_service_exp = financial_highlights.insurance_service_exp,
                        net_asset_value = financial_highlights.net_asset_value,
                        units_outstanding = financial_highlights.units_outstanding,
                        nav_per_unit = financial_highlights.nav_per_unit,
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
                        extra_metrics = financial_highlights.extra_metrics,
                        computed_at = NOW()
                    """,
                    {
                        "report_id": report_id,
                        "ticker": rep["ticker"],
                        "fiscal_year": int(rep["fiscal_year"]),
                        "fiscal_period": rep["fiscal_period"],
                        "period_months": int(rep["period_months"]),
                        "period_end": rep["period_end"],
                        "taxonomy_type": rep["taxonomy_type"],
                        "currency": rep["currency"],
                        "shares_outstanding": rep["hl_shares_outstanding"],
                        "npl_gross_pct": rep["hl_npl_gross_pct"],
                        "nim_pct": rep["hl_nim_pct"],
                        "car_pct": rep["hl_car_pct"],
                        "insurance_service_rev": rep["hl_insurance_service_rev"],
                        "insurance_service_exp": rep["hl_insurance_service_exp"],
                        "net_asset_value": rep["hl_net_asset_value"],
                        "units_outstanding": rep["hl_units_outstanding"],
                        "nav_per_unit": rep["hl_nav_per_unit"],
                        "extra_metrics": json.dumps(extra_metrics),
                        **computed,
                    },
                )
                updated += 1
        conn.commit()
    print(f"Backfilled {updated} official financial_highlights rows.")


if __name__ == "__main__":
    main()
