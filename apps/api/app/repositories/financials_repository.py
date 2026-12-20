from decimal import Decimal
from typing import Any, Optional

from psycopg import Connection

from app.core.financials_metrics import infer_value_type


def _num(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, Decimal):
        return float(val)
    return float(val)


def _date_str(val: Any) -> str | None:
    if val is None:
        return None
    return val.isoformat() if hasattr(val, "isoformat") else str(val)


def list_issuers(
    conn: Connection,
    q: Optional[str] = None,
    sector: Optional[str] = None,
    has_financials: Optional[bool] = None,
    limit: int = 2000,
    offset: int = 0,
) -> dict[str, Any]:
    with conn.cursor() as cur:
        conditions: list[str] = []
        params: list[Any] = []

        if q and q.strip():
            like = f"%{q.strip()}%"
            conditions.append(
                "(cp.ticker ILIKE %s OR cp.company_name ILIKE %s OR COALESCE(cp.sector, '') ILIKE %s OR COALESCE(cp.subsector, '') ILIKE %s)"
            )
            params.extend([like, like, like, like])

        if sector and sector.strip().lower() not in ("", "all"):
            conditions.append("cp.sector = %s")
            params.append(sector.strip())

        if has_financials is True:
            conditions.append("fr.id IS NOT NULL")
        elif has_financials is False:
            conditions.append("fr.id IS NULL")

        where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""

        lateral_join = """
            LEFT JOIN LATERAL (
                SELECT r.id, r.fiscal_year, r.fiscal_period, r.currency, r.taxonomy_type, r.source_type
                FROM financial_reports r
                WHERE r.ticker = cp.ticker
                  AND r.is_latest = true
                  AND r.source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf')
                ORDER BY r.fiscal_year DESC, r.period_months DESC, (r.entity_scope <> 'consolidated'), r.id DESC
                LIMIT 1
            ) fr ON TRUE
        """

        cur.execute(
            f"""
            SELECT COUNT(*) AS total
            FROM company_profiles cp
            {lateral_join}
            {where_sql}
            """,
            params,
        )
        total = int(cur.fetchone()["total"])

        cur.execute(
            f"""
            SELECT
                cp.ticker,
                cp.company_name,
                cp.sector,
                cp.subsector,
                fr.id AS report_id,
                fr.fiscal_year,
                fr.fiscal_period,
                fr.currency,
                fr.taxonomy_type,
                fr.source_type
            FROM company_profiles cp
            {lateral_join}
            {where_sql}
            ORDER BY (fr.id IS NULL), cp.ticker ASC
            LIMIT %s OFFSET %s
            """,
            params + [limit, offset],
        )
        rows = cur.fetchall()

        cur.execute(
            """
            SELECT DISTINCT sector
            FROM company_profiles
            WHERE sector IS NOT NULL AND sector <> '' AND sector <> '-'
            ORDER BY sector
            """
        )
        sectors = [r["sector"] for r in cur.fetchall()]

        items = [
            {
                "ticker": r["ticker"],
                "companyName": r["company_name"],
                "sector": r["sector"],
                "subsector": r["subsector"],
                "hasFinancials": r["report_id"] is not None,
                "latestPeriod": (
                    f"{r['fiscal_year']}-{r['fiscal_period']}"
                    if r["report_id"] is not None
                    else None
                ),
                "currency": r["currency"],
                "taxonomyType": r["taxonomy_type"],
                "sourceType": r["source_type"],
            }
            for r in rows
        ]
        return {
            "ok": True,
            "total": total,
            "sectors": sectors,
            "items": items,
        }


def list_financial_highlights(
    conn: Connection,
    q: Optional[str] = None,
    taxonomy_type: Optional[str] = None,
    currency: Optional[str] = None,
    period: Optional[str] = None,
    source_mode: str = "official",
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    with conn.cursor() as cur:
        conditions = ["r.is_latest = true"]
        params: list[Any] = []

        if source_mode == "official":
            conditions.append("r.source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf')")

        if q and q.strip():
            like = f"%{q.strip()}%"
            conditions.append("(r.ticker ILIKE %s OR cp.company_name ILIKE %s OR COALESCE(cp.sector, '') ILIKE %s)")
            params.extend([like, like, like])

        if taxonomy_type and taxonomy_type.strip().lower() not in ("", "all"):
            conditions.append("r.taxonomy_type = %s")
            params.append(taxonomy_type.strip().lower())

        if currency and currency.strip().upper() not in ("", "ALL"):
            conditions.append("r.currency = %s")
            params.append(currency.strip().upper())

        if period and "-" in period:
            parts = period.split("-", 1)
            if len(parts) == 2 and parts[0].isdigit():
                conditions.append("r.fiscal_year = %s AND r.fiscal_period = %s")
                params.extend([int(parts[0]), parts[1].upper()])

        where_sql = f"WHERE {' AND '.join(conditions)}"

        cur.execute(
            f"""
            SELECT COUNT(*) AS total
            FROM financial_reports r
            JOIN financial_highlights h ON h.report_id = r.id
            LEFT JOIN company_profiles cp ON cp.ticker = r.ticker
            {where_sql}
            """,
            params,
        )
        total = int(cur.fetchone()["total"])

        cur.execute(
            f"""
            SELECT
                r.id AS report_id,
                r.ticker,
                COALESCE(cp.company_name, r.ticker) AS company_name,
                cp.sector,
                cp.subsector,
                r.fiscal_year,
                r.fiscal_period,
                r.period_start,
                r.period_end,
                r.period_months,
                r.audit_status,
                r.entity_scope,
                r.taxonomy_type,
                r.is_sharia,
                r.accounting_standard,
                r.bs_format,
                r.is_format,
                r.cf_format,
                r.revision_no,
                r.is_restated,
                r.currency,
                r.unit_scale,
                r.fx_closing_rate,
                r.fx_average_rate,
                r.fx_rate_source,
                r.source_type,
                r.raw_meta,
                h.revenue,
                h.gross_profit,
                h.operating_income,
                h.net_income_total,
                h.net_income_parent,
                h.total_assets,
                h.total_liabilities,
                h.total_equity_parent,
                h.cash_and_equivalents,
                h.total_debt,
                h.operating_cash_flow,
                h.capex,
                h.free_cash_flow,
                h.eps_basic,
                h.net_interest_income,
                h.total_loans,
                h.total_deposits,
                h.npl_gross_pct,
                h.casa_pct,
                h.insurance_service_rev,
                h.net_asset_value,
                h.units_outstanding,
                h.nav_per_unit,
                h.revenue_idr,
                h.net_income_parent_idr,
                h.total_assets_idr,
                h.total_equity_parent_idr,
                h.fx_closing_rate_used,
                h.fx_average_rate_used,
                h.npm_pct,
                h.roa_pct,
                h.roe_pct,
                h.der,
                h.current_ratio,
                h.extra_metrics,
                r.items_count
            FROM financial_reports r
            JOIN financial_highlights h ON h.report_id = r.id
            LEFT JOIN company_profiles cp ON cp.ticker = r.ticker
            {where_sql}
            ORDER BY
                r.fiscal_year DESC,
                r.period_months DESC,
                COALESCE(h.total_assets_idr, h.total_assets, 0) DESC,
                r.ticker ASC
            LIMIT %s OFFSET %s
            """,
            params + [limit, offset],
        )
        rows = cur.fetchall()

        cur.execute(
            """
            SELECT DISTINCT fiscal_year, fiscal_period, period_months
            FROM financial_reports
            WHERE is_latest = true
              AND (%s = 'all' OR source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf'))
            ORDER BY fiscal_year DESC, period_months DESC
            """,
            [source_mode],
        )
        periods = [
            f"{p['fiscal_year']}-{p['fiscal_period']}" for p in cur.fetchall()
        ]

        cur.execute(
            """
            SELECT DISTINCT taxonomy_type
            FROM financial_reports
            WHERE is_latest = true
              AND (%s = 'all' OR source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf'))
            ORDER BY taxonomy_type
            """,
            [source_mode],
        )
        taxonomies = [t["taxonomy_type"] for t in cur.fetchall()]

        items = []
        for r in rows:
            raw_meta = r["raw_meta"] or {}
            extra_metrics = r["extra_metrics"] or {}
            items.append(
                {
                    "reportId": int(r["report_id"]),
                    "ticker": r["ticker"],
                    "companyName": r["company_name"],
                    "sector": r["sector"],
                    "subsector": r["subsector"],
                    "fiscalYear": int(r["fiscal_year"]),
                    "fiscalPeriod": r["fiscal_period"],
                    "periodLabel": f"{r['fiscal_year']}-{r['fiscal_period']}",
                    "periodStart": _date_str(r["period_start"]),
                    "periodEnd": _date_str(r["period_end"]),
                    "periodMonths": int(r["period_months"]),
                    "auditStatus": r["audit_status"],
                    "entityScope": r["entity_scope"],
                    "taxonomyType": r["taxonomy_type"],
                    "isSharia": bool(r["is_sharia"]),
                    "accountingStandard": r["accounting_standard"],
                    "bsFormat": r["bs_format"],
                    "isFormat": r["is_format"],
                    "cfFormat": r["cf_format"],
                    "revisionNo": int(r["revision_no"]),
                    "isRestated": bool(r["is_restated"]),
                    "currency": r["currency"],
                    "unitScale": int(r["unit_scale"]),
                    "sourceType": r["source_type"],
                    "itemsCount": int(r["items_count"]),
                    "fxClosingRateUsed": _num(r["fx_closing_rate_used"]),
                    "fxAverageRateUsed": _num(r["fx_average_rate_used"]),
                    "fxAvgIsEstimate": bool(extra_metrics.get("fx_avg_is_estimate", False)),
                    "presentationRounding": raw_meta.get("presentation_rounding"),
                    "warnings": raw_meta.get("warnings") or [],
                    "highlights": {
                        "revenue": _num(r["revenue"]),
                        "grossProfit": _num(r["gross_profit"]),
                        "operatingIncome": _num(r["operating_income"]),
                        "netIncomeTotal": _num(r["net_income_total"]),
                        "netIncomeParent": _num(r["net_income_parent"]),
                        "totalAssets": _num(r["total_assets"]),
                        "totalLiabilities": _num(r["total_liabilities"]),
                        "totalEquityParent": _num(r["total_equity_parent"]),
                        "cashAndEquivalents": _num(r["cash_and_equivalents"]),
                        "totalDebt": _num(r["total_debt"]),
                        "operatingCashFlow": _num(r["operating_cash_flow"]),
                        "capex": _num(r["capex"]),
                        "freeCashFlow": _num(r["free_cash_flow"]),
                        "epsBasic": _num(r["eps_basic"]),
                        "netInterestIncome": _num(r["net_interest_income"]),
                        "totalLoans": _num(r["total_loans"]),
                        "totalDeposits": _num(r["total_deposits"]),
                        "nplGrossPct": _num(r["npl_gross_pct"]),
                        "casaPct": _num(r["casa_pct"]),
                        "insuranceServiceRev": _num(r["insurance_service_rev"]),
                        "netAssetValue": _num(r["net_asset_value"]),
                        "unitsOutstanding": _num(r["units_outstanding"]),
                        "navPerUnit": _num(r["nav_per_unit"]),
                        "revenueIdr": _num(r["revenue_idr"]),
                        "netIncomeParentIdr": _num(r["net_income_parent_idr"]),
                        "totalAssetsIdr": _num(r["total_assets_idr"]),
                        "totalEquityParentIdr": _num(r["total_equity_parent_idr"]),
                        "npmPct": _num(r["npm_pct"]),
                        "roaPct": _num(r["roa_pct"]),
                        "roePct": _num(r["roe_pct"]),
                        "der": _num(r["der"]),
                        "currentRatio": _num(r["current_ratio"]),
                    },
                }
            )

        return {
            "ok": True,
            "total": total,
            "periods": periods,
            "taxonomies": taxonomies,
            "items": items,
        }


def get_financial_report_detail(
    conn: Connection,
    ticker: str,
    period: Optional[str] = None,
    source_mode: str = "official",
) -> dict[str, Any] | None:
    sym = ticker.strip().upper()
    with conn.cursor() as cur:
        conditions = ["r.ticker = %s", "r.is_latest = true"]
        params: list[Any] = [sym]
        if source_mode == "official":
            conditions.append("r.source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf')")
        if period and "-" in period:
            parts = period.split("-", 1)
            if len(parts) == 2 and parts[0].isdigit():
                conditions.append("r.fiscal_year = %s AND r.fiscal_period = %s")
                params.extend([int(parts[0]), parts[1].upper()])

        cur.execute(
            f"""
            SELECT
                r.*,
                COALESCE(cp.company_name, r.ticker) AS company_name,
                cp.sector,
                cp.subsector
            FROM financial_reports r
            LEFT JOIN company_profiles cp ON cp.ticker = r.ticker
            WHERE {' AND '.join(conditions)}
            ORDER BY r.fiscal_year DESC, r.period_months DESC, (r.entity_scope <> 'consolidated'), r.id DESC
            LIMIT 1
            """,
            params,
        )
        rep = cur.fetchone()
        if not rep:
            return None

        cur.execute(
            "SELECT * FROM financial_highlights WHERE report_id = %s",
            [rep["id"]],
        )
        hl = cur.fetchone() or {}

        cur.execute(
            """
            SELECT
                i.id,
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
                a.label_id AS account_label_id,
                a.label_en AS account_label_en,
                a.value_type AS account_value_type,
                a.is_instant AS account_is_instant,
                a.parent_code AS account_parent_code
            FROM financial_statement_items i
            LEFT JOIN financial_accounts a ON a.code = i.account_code
            WHERE i.report_id = %s
            ORDER BY i.statement_type, i.id
            """,
            [rep["id"]],
        )
        item_rows = cur.fetchall()

        cur.execute(
            """
            SELECT DISTINCT fiscal_year, fiscal_period, period_months
            FROM financial_reports
            WHERE ticker = %s
              AND is_latest = true
              AND (%s = 'all' OR source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf'))
            ORDER BY fiscal_year DESC, period_months DESC
            """,
            [sym, source_mode],
        )
        available_periods = [
            f"{p['fiscal_year']}-{p['fiscal_period']}" for p in cur.fetchall()
        ]

        fx_close = _num(hl.get("fx_closing_rate_used") or rep["fx_closing_rate"])
        fx_avg = _num(hl.get("fx_average_rate_used") or rep["fx_average_rate"])
        fx_rate_source = rep.get("fx_rate_source")
        is_idr = rep["currency"] == "IDR"

        statements: dict[str, list[dict[str, Any]]] = {
            "balance_sheet": [],
            "income_statement": [],
            "cash_flow": [],
            "equity_change": [],
            "note": [],
        }
        mapped_count = 0
        for row in item_rows:
            is_mapped = row["account_code"] is not None
            if is_mapped:
                mapped_count += 1
            vtype = infer_value_type(
                row["account_value_type"],
                row["raw_key"],
                row["statement_type"],
                (row["extra"] or {}).get("unit_ref"),
            )
            amt = _num(row["amount"])
            rate_for_row = (
                1.0
                if is_idr
                else (fx_close if row["period_basis"] == "instant" else fx_avg)
            )
            amount_idr = (
                round(amt * rate_for_row, 2)
                if (amt is not None and rate_for_row is not None and vtype in ("currency", "per_share"))
                else None
            )
            entry = {
                "id": int(row["id"]),
                "statementType": row["statement_type"],
                "sectionCode": row["section_code"],
                "accountCode": row["account_code"],
                "rawKey": row["raw_key"],
                "labelId": row["account_label_id"] or row["raw_label"],
                "labelEn": row["account_label_en"] or (row["extra"] or {}).get("label_en") or row["raw_key"],
                "valueType": vtype,
                "amount": amt,
                "rawAmount": _num(row["raw_amount"]),
                "amountIdr": amount_idr,
                "periodBasis": row["period_basis"],
                "isTotal": bool(row["is_total"]),
                "isMapped": is_mapped,
                "parentCode": row["account_parent_code"],
            }
            statements.setdefault(row["statement_type"], []).append(entry)

        raw_meta = rep["raw_meta"] or {}
        extra_metrics = hl.get("extra_metrics") or {}
        return {
            "ok": True,
            "report": {
                "reportId": int(rep["id"]),
                "ticker": rep["ticker"],
                "companyName": rep["company_name"],
                "sector": rep["sector"],
                "subsector": rep["subsector"],
                "fiscalYear": int(rep["fiscal_year"]),
                "fiscalPeriod": rep["fiscal_period"],
                "periodLabel": f"{rep['fiscal_year']}-{rep['fiscal_period']}",
                "periodStart": _date_str(rep["period_start"]),
                "periodEnd": _date_str(rep["period_end"]),
                "periodMonths": int(rep["period_months"]),
                "auditStatus": rep["audit_status"],
                "entityScope": rep["entity_scope"],
                "taxonomyType": rep["taxonomy_type"],
                "isSharia": bool(rep["is_sharia"]),
                "accountingStandard": rep["accounting_standard"],
                "bsFormat": rep["bs_format"],
                "isFormat": rep["is_format"],
                "cfFormat": rep["cf_format"],
                "revisionNo": int(rep["revision_no"]),
                "isRestated": bool(rep["is_restated"]),
                "currency": rep["currency"],
                "unitScale": int(rep["unit_scale"]),
                "sourceType": rep["source_type"],
                "fxClosingRateUsed": fx_close,
                "fxAverageRateUsed": fx_avg,
                "fxRateSource": fx_rate_source,
                "fxAvgIsEstimate": bool(extra_metrics.get("fx_avg_is_estimate", False)),
                "presentationRounding": raw_meta.get("presentation_rounding"),
                "warnings": raw_meta.get("warnings") or [],
            },
            "highlights": {
                "revenue": _num(hl.get("revenue")),
                "grossProfit": _num(hl.get("gross_profit")),
                "operatingIncome": _num(hl.get("operating_income")),
                "netIncomeTotal": _num(hl.get("net_income_total")),
                "netIncomeParent": _num(hl.get("net_income_parent")),
                "totalAssets": _num(hl.get("total_assets")),
                "totalLiabilities": _num(hl.get("total_liabilities")),
                "totalEquityParent": _num(hl.get("total_equity_parent")),
                "cashAndEquivalents": _num(hl.get("cash_and_equivalents")),
                "totalDebt": _num(hl.get("total_debt")),
                "operatingCashFlow": _num(hl.get("operating_cash_flow")),
                "capex": _num(hl.get("capex")),
                "freeCashFlow": _num(hl.get("free_cash_flow")),
                "epsBasic": _num(hl.get("eps_basic")),
                "netInterestIncome": _num(hl.get("net_interest_income")),
                "totalLoans": _num(hl.get("total_loans")),
                "totalDeposits": _num(hl.get("total_deposits")),
                "casaPct": _num(hl.get("casa_pct")),
                "revenueIdr": _num(hl.get("revenue_idr")),
                "netIncomeParentIdr": _num(hl.get("net_income_parent_idr")),
                "totalAssetsIdr": _num(hl.get("total_assets_idr")),
                "totalEquityParentIdr": _num(hl.get("total_equity_parent_idr")),
                "npmPct": _num(hl.get("npm_pct")),
                "roaPct": _num(hl.get("roa_pct")),
                "roePct": _num(hl.get("roe_pct")),
                "der": _num(hl.get("der")),
                "currentRatio": _num(hl.get("current_ratio")),
            },
            "stats": {
                "totalItems": len(item_rows),
                "mappedItems": mapped_count,
                "unmappedItems": len(item_rows) - mapped_count,
            },
            "availablePeriods": available_periods,
            "statements": statements,
        }
