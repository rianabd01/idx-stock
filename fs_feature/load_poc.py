#!/usr/bin/env python3
"""Proof of Concept loader laporan keuangan BEI (IDX).

Membaca seluruh file sampel di fs_feature/samples/ dan memetakan secara
eksplisit menggunakan fs_feature/mappings/*.json ke skema PostgreSQL
(migrasi 20261219_0001_financial_statements.py).

Penggunaan:
    python fs_feature/load_poc.py --dry-run
    python fs_feature/load_poc.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import time
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent
SAMPLES_DIR = BASE_DIR / "samples"
MAPPINGS_DIR = BASE_DIR / "mappings"
ENV_FILE = REPO_ROOT / "apps" / "api" / ".env"

TWO_DP = Decimal("0.01")
FOUR_DP = Decimal("0.0001")


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def to_decimal(val: Any) -> Decimal | None:
    if val is None:
        return None
    return Decimal(str(val))


def build_account_maps(accounts_seed: dict, aliases_seed: dict) -> tuple[dict[str, dict], dict[tuple[str, str, str, str], str]]:
    accounts_by_code = {row["code"]: row for row in accounts_seed["accounts"]}
    alias_lookup: dict[tuple[str, str, str, str], str] = {}
    for row in aliases_seed["aliases"]:
        key = (
            row["source_type"],
            row["source_key"],
            row.get("taxonomy_type", ""),
            row.get("accounting_standard", ""),
        )
        alias_lookup[key] = row["account_code"]
    return accounts_by_code, alias_lookup


def resolve_account_code(
    alias_lookup: dict[tuple[str, str, str, str], str],
    source_type: str,
    raw_key: str,
    taxonomy_type: str,
    accounting_standard: str,
) -> str | None:
    candidates = [
        (source_type, raw_key, taxonomy_type, accounting_standard),
        (source_type, raw_key, taxonomy_type, ""),
        (source_type, raw_key, "", accounting_standard),
        (source_type, raw_key, "", ""),
    ]
    for key in candidates:
        if key in alias_lookup:
            return alias_lookup[key]
    return None


def normalize_amount(
    raw_amount: Decimal | None,
    unit_scale: int,
    value_type: str | None,
) -> Decimal:
    if raw_amount is None:
        return Decimal("0")
    if value_type in {"percent", "ratio", "shares", "per_share", "count"}:
        return raw_amount
    return raw_amount * Decimal(unit_scale)


def compute_highlight(
    report: dict,
    mapped_items: list[dict],
    field_mapping: dict,
) -> dict[str, Any]:
    hl_map = field_mapping["tables"]["financial_highlights"]
    col_map: dict[str, str] = hl_map["account_to_column"]
    extra_map: dict[str, str] = hl_map["extra_metrics_accounts"]

    values: dict[str, Any] = {
        "ticker": report["ticker"],
        "fiscal_year": report["fiscal_year"],
        "fiscal_period": report["fiscal_period"],
        "period_months": report["period_months"],
        "period_end": report["period_end"],
        "taxonomy_type": report["taxonomy_type"],
        "currency": report["currency"],
        "extra_metrics": {},
    }

    for item in mapped_items:
        code = item["account_code"]
        if not code:
            continue
        if code in col_map:
            values[col_map[code]] = item["amount"]
        elif code in extra_map:
            values["extra_metrics"][extra_map[code]] = str(item["amount"])

    if report["currency"] == "IDR":
        fx_close = Decimal("1")
        fx_avg = Decimal("1")
    else:
        fx_close = to_decimal(report.get("fx_closing_rate"))
        fx_avg = to_decimal(report.get("fx_average_rate"))

    values["fx_closing_rate_used"] = fx_close
    values["fx_average_rate_used"] = fx_avg

    rev = to_decimal(values.get("revenue"))
    ni = to_decimal(values.get("net_income_parent"))
    assets = to_decimal(values.get("total_assets"))
    liab = to_decimal(values.get("total_liabilities"))
    eq = to_decimal(values.get("total_equity_parent"))
    nav = to_decimal(values.get("net_asset_value"))
    units = to_decimal(values.get("units_outstanding"))

    if fx_avg is not None:
        if rev is not None:
            values["revenue_idr"] = (rev * fx_avg).quantize(TWO_DP, rounding=ROUND_HALF_UP)
        if ni is not None:
            values["net_income_parent_idr"] = (ni * fx_avg).quantize(TWO_DP, rounding=ROUND_HALF_UP)
    if fx_close is not None:
        if assets is not None:
            values["total_assets_idr"] = (assets * fx_close).quantize(TWO_DP, rounding=ROUND_HALF_UP)
        if eq is not None:
            values["total_equity_parent_idr"] = (eq * fx_close).quantize(TWO_DP, rounding=ROUND_HALF_UP)

    if rev and ni is not None and rev != 0:
        values["npm_pct"] = (ni / rev * Decimal("100")).quantize(TWO_DP, rounding=ROUND_HALF_UP)
    if assets and ni is not None and assets != 0:
        values["roa_pct"] = (ni / assets * Decimal("100")).quantize(TWO_DP, rounding=ROUND_HALF_UP)
    if eq and ni is not None and eq != 0:
        values["roe_pct"] = (ni / eq * Decimal("100")).quantize(TWO_DP, rounding=ROUND_HALF_UP)
    if eq and liab is not None and eq != 0:
        values["der"] = (liab / eq).quantize(FOUR_DP, rounding=ROUND_HALF_UP)
    if nav is not None and units and units != 0:
        values["nav_per_unit"] = (nav / units).quantize(TWO_DP, rounding=ROUND_HALF_UP)

    return values


def transform_sample(
    sample_path: Path,
    accounts_by_code: dict[str, dict],
    alias_lookup: dict[tuple[str, str, str, str], str],
    field_mapping: dict,
) -> dict[str, Any]:
    raw_bytes = sample_path.read_bytes()
    payload = json.loads(raw_bytes.decode("utf-8"))
    if payload.get("ingest_only"):
        return {
            "file": sample_path.name,
            "ingest_only": True,
            "company_profile": payload["company_profile"],
            "ingest_log": payload["ingest_log"],
        }

    report = dict(payload["report"])
    report["file_hash"] = sha256_bytes(raw_bytes)

    mapped_items: list[dict[str, Any]] = []
    unmapped_count = 0
    for raw_item in payload.get("items", []):
        code = resolve_account_code(
            alias_lookup,
            report["source_type"],
            raw_item["raw_key"],
            report["taxonomy_type"],
            report["accounting_standard"],
        )
        value_type = accounts_by_code[code]["value_type"] if code else None
        raw_amount = to_decimal(raw_item.get("raw_amount"))
        amount = normalize_amount(raw_amount, int(report["unit_scale"]), value_type)
        if code is None:
            unmapped_count += 1
        mapped_items.append(
            {
                "statement_type": raw_item["statement_type"],
                "section_code": raw_item.get("section_code"),
                "account_code": code,
                "raw_key": raw_item["raw_key"],
                "raw_label": raw_item["raw_label"],
                "raw_amount": raw_amount,
                "amount": amount,
                "period_basis": raw_item["period_basis"],
                "sort_order": raw_item.get("sort_order", 0),
                "is_total": bool(raw_item.get("is_total", False)),
                "extra": raw_item.get("extra") or {},
            }
        )

    highlight = compute_highlight(report, mapped_items, field_mapping)
    return {
        "file": sample_path.name,
        "ingest_only": False,
        "company_profile": payload["company_profile"],
        "report": report,
        "items": mapped_items,
        "highlight": highlight,
        "unmapped_items_count": unmapped_count,
    }


def fmt_trillion_idr(val: Any) -> str:
    if val is None:
        return "-"
    num = Decimal(str(val)) / Decimal("1000000000000")
    return f"Rp{num:,.2f} T"


def print_summary(transformed: list[dict[str, Any]]) -> None:
    print("\n=== RINGKASAN MAPPING EKSPLISIT PoC (fs_feature) ===")
    print(f"{'Ticker':<6} {'Type':<14} {'Period':<8} {'Rev#':<4} {'Latest':<6} {'Ccy':<4} {'Scale':>11} {'Rev (IDR)':>14} {'NI (IDR)':>14} {'Unmap':>5}")
    print("-" * 102)
    for rec in transformed:
        if rec["ingest_only"]:
            lg = rec["ingest_log"]
            print(f"{lg['ticker']:<6} {'(delayed)':<14} {'-':<8} {'-':<4} {'-':<6} {'-':<4} {'-':>11} {'-':>14} {'-':>14} {lg['unmapped_items_count']:>5}  status={lg['status']}")
            continue
        r = rec["report"]
        h = rec["highlight"]
        period = f"{r['fiscal_year']}-{r['fiscal_period']}"
        rev_idr = fmt_trillion_idr(h.get("revenue_idr") or h.get("insurance_service_rev"))
        ni_idr = fmt_trillion_idr(h.get("net_income_parent_idr"))
        print(
            f"{r['ticker']:<6} {r['taxonomy_type']:<14} {period:<8} r{r['revision_no']:<3} "
            f"{str(r['is_latest']):<6} {r['currency']:<4} {r['unit_scale']:>11,} "
            f"{rev_idr:>14} {ni_idr:>14} {rec['unmapped_items_count']:>5}"
        )

    print("\n=== CEK NORMALISASI NON-CURRENCY (JANGAN DIKALI unit_scale) ===")
    for rec in transformed:
        if rec["ingest_only"]:
            continue
        r = rec["report"]
        for it in rec["items"]:
            if it["account_code"] in {"bk.casa_pct", "bk.npl_gross_pct", "bk.lar_pct", "cic.units_outstanding"}:
                print(
                    f"  {r['ticker']} {it['raw_key']} -> {it['account_code']}: "
                    f"raw={it['raw_amount']}, norm={it['amount']} (unit_scale={r['unit_scale']:,})"
                )

    print("\n=== CEK KIK (NAB / UNIT PENYERTAAN) ===")
    for rec in transformed:
        if rec["ingest_only"]:
            continue
        if rec["report"]["taxonomy_type"] == "cic":
            h = rec["highlight"]
            print(
                f"  {h['ticker']}: total_assets={h.get('total_assets')}, "
                f"net_asset_value={h.get('net_asset_value')}, "
                f"units={h.get('units_outstanding')}, nav_per_unit={h.get('nav_per_unit')}"
            )


def run_db_load(fx_data: dict, accounts_seed: dict, aliases_seed: dict, transformed: list[dict]) -> None:
    import psycopg
    from psycopg.types.json import Jsonb

    load_dotenv(ENV_FILE)
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError(f"DATABASE_URL tidak ditemukan di {ENV_FILE}")

    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            # 1. Seed fx_rates
            for fx in fx_data["rates"]:
                cur.execute(
                    """
                    INSERT INTO fx_rates (rate_date, base_currency, quote_currency, rate_source, rate, raw_meta)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (rate_date, base_currency, quote_currency, rate_source)
                    DO UPDATE SET rate = EXCLUDED.rate, raw_meta = EXCLUDED.raw_meta, fetched_at = now()
                    """,
                    (
                        fx["rate_date"],
                        fx["base_currency"],
                        fx["quote_currency"],
                        fx["rate_source"],
                        fx["rate"],
                        Jsonb(fx.get("raw_meta") or {}),
                    ),
                )

            # 2. Seed financial_accounts (induk dulu baru anak)
            parents = [a for a in accounts_seed["accounts"] if a["parent_code"] is None]
            children = [a for a in accounts_seed["accounts"] if a["parent_code"] is not None]
            for a in parents + children:
                cur.execute(
                    """
                    INSERT INTO financial_accounts (
                        code, statement_type, taxonomy_type, accounting_standard,
                        label_id, label_en, value_type, is_instant, parent_code, normal_sign, sort_order
                    )
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                    ON CONFLICT (code) DO UPDATE SET
                        statement_type = EXCLUDED.statement_type,
                        taxonomy_type = EXCLUDED.taxonomy_type,
                        accounting_standard = EXCLUDED.accounting_standard,
                        label_id = EXCLUDED.label_id,
                        label_en = EXCLUDED.label_en,
                        value_type = EXCLUDED.value_type,
                        is_instant = EXCLUDED.is_instant,
                        parent_code = EXCLUDED.parent_code,
                        normal_sign = EXCLUDED.normal_sign,
                        sort_order = EXCLUDED.sort_order
                    """,
                    (
                        a["code"],
                        a["statement_type"],
                        a["taxonomy_type"],
                        a["accounting_standard"],
                        a["label_id"],
                        a["label_en"],
                        a["value_type"],
                        a["is_instant"],
                        a["parent_code"],
                        a["normal_sign"],
                        a["sort_order"],
                    ),
                )

            # 3. Seed financial_account_aliases
            for al in aliases_seed["aliases"]:
                cur.execute(
                    """
                    INSERT INTO financial_account_aliases (
                        source_type, source_key, account_code, taxonomy_type, accounting_standard
                    )
                    VALUES (%s,%s,%s,%s,%s)
                    ON CONFLICT (source_type, source_key, taxonomy_type, accounting_standard)
                    DO UPDATE SET account_code = EXCLUDED.account_code
                    """,
                    (
                        al["source_type"],
                        al["source_key"],
                        al["account_code"],
                        al.get("taxonomy_type", ""),
                        al.get("accounting_standard", ""),
                    ),
                )

            # 4. Ingest company_profiles stubs + reports + items + highlights + logs
            for rec in transformed:
                t0 = time.perf_counter()
                cp = rec["company_profile"]
                cp_hash = sha256_bytes(json.dumps(cp, sort_keys=True).encode("utf-8"))
                cur.execute(
                    """
                    INSERT INTO company_profiles (
                        ticker, company_name, sector, subsector, source_path, profile_hash
                    )
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (ticker) DO NOTHING
                    """,
                    (
                        cp["ticker"],
                        cp["company_name"],
                        cp.get("sector"),
                        cp.get("subsector"),
                        f"poc://fs_feature/{cp['ticker']}",
                        cp_hash,
                    ),
                )

                if rec["ingest_only"]:
                    lg = rec["ingest_log"]
                    cur.execute(
                        """
                        INSERT INTO financial_ingest_logs (
                            report_id, ticker, source_type, source_url, status,
                            unmapped_items_count, duration_ms, error_message, meta
                        )
                        VALUES (NULL, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            lg["ticker"],
                            lg["source_type"],
                            lg.get("source_url"),
                            lg["status"],
                            lg.get("unmapped_items_count", 0),
                            lg.get("duration_ms", 0),
                            lg.get("error_message"),
                            Jsonb(lg.get("meta") or {}),
                        ),
                    )
                    continue

                r = rec["report"]
                if r["is_latest"]:
                    cur.execute(
                        """
                        UPDATE financial_reports
                        SET is_latest = false, updated_at = now()
                        WHERE ticker = %s AND fiscal_year = %s AND fiscal_period = %s
                          AND period_months = %s AND entity_scope = %s AND revision_no <> %s
                        """,
                        (
                            r["ticker"],
                            r["fiscal_year"],
                            r["fiscal_period"],
                            r["period_months"],
                            r["entity_scope"],
                            r["revision_no"],
                        ),
                    )

                cur.execute(
                    """
                    INSERT INTO financial_reports (
                        ticker, fiscal_year, fiscal_period, period_start, period_end, period_months,
                        audit_status, entity_scope, taxonomy_type, is_sharia, accounting_standard,
                        bs_format, is_format, cf_format, revision_no, is_restated, is_latest,
                        currency, functional_currency, unit_scale, fx_closing_rate, fx_average_rate,
                        fx_rate_source, source_type, source_url, file_hash, filed_at, raw_meta
                    )
                    VALUES (
                        %s,%s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,%s
                    )
                    ON CONFLICT (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)
                    DO UPDATE SET
                        is_restated = EXCLUDED.is_restated,
                        is_latest = EXCLUDED.is_latest,
                        audit_status = EXCLUDED.audit_status,
                        currency = EXCLUDED.currency,
                        unit_scale = EXCLUDED.unit_scale,
                        fx_closing_rate = EXCLUDED.fx_closing_rate,
                        fx_average_rate = EXCLUDED.fx_average_rate,
                        file_hash = EXCLUDED.file_hash,
                        raw_meta = EXCLUDED.raw_meta,
                        updated_at = now()
                    RETURNING id
                    """,
                    (
                        r["ticker"], r["fiscal_year"], r["fiscal_period"], r["period_start"], r["period_end"], r["period_months"],
                        r["audit_status"], r["entity_scope"], r["taxonomy_type"], r["is_sharia"], r["accounting_standard"],
                        r["bs_format"], r["is_format"], r["cf_format"], r["revision_no"], r["is_restated"], r["is_latest"],
                        r["currency"], r["functional_currency"], r["unit_scale"], r["fx_closing_rate"], r["fx_average_rate"],
                        r["fx_rate_source"], r["source_type"], r["source_url"], r["file_hash"], r["filed_at"], Jsonb(r.get("raw_meta") or {}),
                    ),
                )
                report_id = cur.fetchone()[0]

                for it in rec["items"]:
                    cur.execute(
                        """
                        INSERT INTO financial_statement_items (
                            report_id, statement_type, section_code, account_code, raw_key, raw_label,
                            raw_amount, amount, period_basis, sort_order, is_total, extra
                        )
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                        ON CONFLICT (report_id, statement_type, raw_key, period_basis)
                        DO UPDATE SET
                            account_code = EXCLUDED.account_code,
                            raw_label = EXCLUDED.raw_label,
                            raw_amount = EXCLUDED.raw_amount,
                            amount = EXCLUDED.amount,
                            extra = EXCLUDED.extra
                        """,
                        (
                            report_id, it["statement_type"], it["section_code"], it["account_code"],
                            it["raw_key"], it["raw_label"], it["raw_amount"], it["amount"],
                            it["period_basis"], it["sort_order"], it["is_total"], Jsonb(it["extra"]),
                        ),
                    )

                h = rec["highlight"]
                cur.execute(
                    """
                    INSERT INTO financial_highlights (
                        report_id, ticker, fiscal_year, fiscal_period, period_months, period_end,
                        taxonomy_type, currency, revenue, operating_income, net_income_parent,
                        total_assets, total_liabilities, total_equity_parent, cash_and_equivalents,
                        total_loans, total_deposits, npl_gross_pct, casa_pct,
                        insurance_service_rev, insurance_service_exp,
                        net_asset_value, units_outstanding, nav_per_unit,
                        revenue_idr, net_income_parent_idr, total_assets_idr, total_equity_parent_idr,
                        fx_closing_rate_used, fx_average_rate_used,
                        roe_pct, roa_pct, npm_pct, der, extra_metrics, computed_at
                    )
                    VALUES (
                        %s,%s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,
                        %s,%s,%s,%s,
                        %s,%s,%s,%s,
                        %s,%s,
                        %s,%s,%s,
                        %s,%s,%s,%s,
                        %s,%s,
                        %s,%s,%s,%s,%s,now()
                    )
                    ON CONFLICT (report_id) DO UPDATE SET
                        revenue = EXCLUDED.revenue,
                        operating_income = EXCLUDED.operating_income,
                        net_income_parent = EXCLUDED.net_income_parent,
                        total_assets = EXCLUDED.total_assets,
                        total_liabilities = EXCLUDED.total_liabilities,
                        total_equity_parent = EXCLUDED.total_equity_parent,
                        cash_and_equivalents = EXCLUDED.cash_and_equivalents,
                        total_loans = EXCLUDED.total_loans,
                        total_deposits = EXCLUDED.total_deposits,
                        npl_gross_pct = EXCLUDED.npl_gross_pct,
                        casa_pct = EXCLUDED.casa_pct,
                        insurance_service_rev = EXCLUDED.insurance_service_rev,
                        insurance_service_exp = EXCLUDED.insurance_service_exp,
                        net_asset_value = EXCLUDED.net_asset_value,
                        units_outstanding = EXCLUDED.units_outstanding,
                        nav_per_unit = EXCLUDED.nav_per_unit,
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
                        extra_metrics = EXCLUDED.extra_metrics,
                        computed_at = now()
                    """,
                    (
                        report_id, h["ticker"], h["fiscal_year"], h["fiscal_period"], h["period_months"], h["period_end"],
                        h["taxonomy_type"], h["currency"], h.get("revenue"), h.get("operating_income"), h.get("net_income_parent"),
                        h.get("total_assets"), h.get("total_liabilities"), h.get("total_equity_parent"), h.get("cash_and_equivalents"),
                        h.get("total_loans"), h.get("total_deposits"), h.get("npl_gross_pct"), h.get("casa_pct"),
                        h.get("insurance_service_rev"), h.get("insurance_service_exp"),
                        h.get("net_asset_value"), h.get("units_outstanding"), h.get("nav_per_unit"),
                        h.get("revenue_idr"), h.get("net_income_parent_idr"), h.get("total_assets_idr"), h.get("total_equity_parent_idr"),
                        h.get("fx_closing_rate_used"), h.get("fx_average_rate_used"),
                        h.get("roe_pct"), h.get("roa_pct"), h.get("npm_pct"), h.get("der"), Jsonb(h.get("extra_metrics") or {}),
                    ),
                )

                duration_ms = int((time.perf_counter() - t0) * 1000)
                cur.execute(
                    """
                    INSERT INTO financial_ingest_logs (
                        report_id, ticker, source_type, source_url, status,
                        unmapped_items_count, duration_ms, error_message, meta
                    )
                    VALUES (%s,%s,%s,%s,'mapped',%s,%s,NULL,%s)
                    """,
                    (
                        report_id, r["ticker"], r["source_type"], r.get("source_url"),
                        rec["unmapped_items_count"], duration_ms, Jsonb({"sample_file": rec["file"]}),
                    ),
                )

            # 5. Negative test: duplicate is_latest=true must be rejected by idx_fin_reports_latest
            cur.execute("SAVEPOINT sp_test_latest")
            dup_rejected = False
            try:
                cur.execute(
                    """
                    INSERT INTO financial_reports (
                        ticker, fiscal_year, fiscal_period, period_end, period_months,
                        entity_scope, taxonomy_type, revision_no, is_latest, source_type
                    )
                    VALUES ('TUGU', 2025, 'FY', '2025-12-31', 12, 'consolidated', 'insurance', 99, true, 'manual')
                    """
                )
            except psycopg.errors.UniqueViolation:
                dup_rejected = True
            finally:
                cur.execute("ROLLBACK TO SAVEPOINT sp_test_latest")

            if not dup_rejected:
                raise AssertionError("idx_fin_reports_latest gagal menolak duplikat is_latest=true!")

            # 6. Summary counts from DB
            print("\n=== VERIFIKASI DB LOKAL ===")
            for tbl in (
                "company_profiles",
                "fx_rates",
                "financial_accounts",
                "financial_account_aliases",
                "financial_reports",
                "financial_statement_items",
                "financial_highlights",
                "financial_ingest_logs",
            ):
                cur.execute(f"SELECT count(*) FROM {tbl}")
                print(f"  {tbl:<28}: {cur.fetchone()[0]} rows")
            print(f"  Constraint test idx_fin_reports_latest duplicate is_latest=true rejected: {dup_rejected}")

            print("\n=== QUERY LINTAS MATA UANG (USD vs IDR dalam financial_highlights) ===")
            cur.execute(
                """
                SELECT r.ticker, r.taxonomy_type, r.currency, r.unit_scale,
                       h.revenue_idr, h.net_income_parent_idr, h.fx_average_rate_used, r.is_latest
                FROM financial_reports r
                JOIN financial_highlights h ON h.report_id = r.id
                WHERE r.is_latest = true AND r.ticker IN ('ICBP', 'INCO', 'TLKM', 'PGAS', 'TUGU')
                ORDER BY r.taxonomy_type, r.ticker
                """
            )
            for row in cur.fetchall():
                print(" ", row)

        conn.commit()
    print("\nPoC DB load selesai & ter-commit.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Jalankan transformasi & mapping tanpa menulis ke PostgreSQL")
    args = parser.parse_args()

    fx_data = load_json(SAMPLES_DIR / "fx_rates_sample.json")
    accounts_seed = load_json(MAPPINGS_DIR / "accounts_seed.json")
    aliases_seed = load_json(MAPPINGS_DIR / "account_aliases.json")
    field_mapping = load_json(MAPPINGS_DIR / "field_mapping.json")

    accounts_by_code, alias_lookup = build_account_maps(accounts_seed, aliases_seed)

    sample_files = sorted(
        p for p in SAMPLES_DIR.glob("*.json") if p.name != "fx_rates_sample.json"
    )
    transformed = [
        transform_sample(p, accounts_by_code, alias_lookup, field_mapping)
        for p in sample_files
    ]
    print_summary(transformed)

    if args.dry_run:
        print("\n[dry-run] Tidak ada perubahan ditulis ke DB.")
        return

    run_db_load(fx_data, accounts_seed, aliases_seed, transformed)


if __name__ == "__main__":
    main()
