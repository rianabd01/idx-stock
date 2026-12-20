#!/usr/bin/env python3
"""Parser fallback XLSX resmi BEI (FinancialStatement-*.xlsx) ke PostgreSQL idx-stock.

Perbedaan penting vs parse_idx_xbrl.py:
  1. Metadata wajib dibaca dari sheet '1000000' (bukan sheet 'Context' yang berisi tanggal template 2011).
  2. Nilai numerik mata uang di XLSX MASIH terskala sesuai LevelOfRoundingUsedInFinancialStatements,
     jadi WAJIB dikali unit_scale (berbeda dengan instance.xbrl yang sudah satuan penuh!).
  3. Rasio/percent/shares/per_share TIDAK dikali unit_scale.
  4. Guard sanitasi period_start > period_end (contoh nyata: UNVR Q1 2026).

Penggunaan:
    python fs_feature/parse_idx_xlsx.py --all-subfolders --dry-run
    python fs_feature/parse_idx_xlsx.py --all-subfolders
"""

from __future__ import annotations

import argparse
import re
import sys
from decimal import Decimal
from pathlib import Path
from typing import Any

import openpyxl

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

import parse_idx_xbrl as px  # noqa: E402

MAPPINGS_DIR = BASE_DIR / "mappings"


def _match_sheet_format(sheet_name: str, regex_pairs: list[list[str]]) -> str | None:
    for pat, val in regex_pairs:
        if re.match(pat, sheet_name):
            return val
    return None


def _detect_statement_type(sheet_name: str) -> str | None:
    if re.match(r"^\d2\d{5}$", sheet_name):
        return "balance_sheet"
    if re.match(r"^\d3\d{5}$", sheet_name):
        return "income_statement"
    if re.match(r"^\d5\d{5}$", sheet_name):
        return "cash_flow"
    return None


def _extract_1000000_meta(wb) -> dict[str, str]:
    ws = wb["1000000"]
    out: dict[str, str] = {}
    for row in ws.iter_rows(values_only=True):
        if not row or row[0] is None:
            continue
        k = str(row[0]).strip().lower()
        v = "" if len(row) < 2 or row[1] is None else str(row[1]).strip()
        if not v:
            continue
        out[k] = v
    return out


def _pick(meta: dict[str, str], *substrings: str) -> str:
    for k, v in meta.items():
        if all(s in k for s in substrings):
            return v
    return ""


def parse_xlsx_file(xlsx_path: Path, dei_map: dict, accounts_by_code: dict, alias_lookup: dict) -> dict[str, Any]:
    file_hash = px.sha256_bytes(xlsx_path.read_bytes())
    warnings: list[str] = []

    wb = openpyxl.load_workbook(xlsx_path, data_only=True, read_only=True)
    try:
        meta = _extract_1000000_meta(wb)
        ticker = _pick(meta, "kode entitas").upper()
        company_name = _pick(meta, "nama entitas") or ticker
        sector = _pick(meta, "sektor") or None
        subsector = _pick(meta, "subsektor") or None
        main_industry = _pick(meta, "industri utama")
        accounting_standard = _pick(meta, "standar", "akut") or _pick(meta, "standar", "akunt") or "PSAK"
        submission_period = _pick(meta, "periode penyampaian")
        raw_start = _pick(meta, "tanggal awal periode berjalan")
        period_end = _pick(meta, "tanggal akhir periode berjalan")
        presentation_currency = _pick(meta, "mata uang pelaporan")
        presentation_rounding = _pick(meta, "pembulatan")
        audit_status_raw = _pick(meta, "jenis laporan atas laporan keuangan")
        entity_scope_raw = _pick(meta, "entitas tunggal", "grup") or _pick(meta, "kelompok") or "Entitas grup"
        filed_date = _pick(meta, "tanggal surat pernyataan direksi")
        filing_fx_raw = _pick(meta, "kurs konversi")

        taxonomy_type = px.match_prefix_map(main_industry, dei_map["main_industry_map"]) or "general"
        period_meta = px.match_prefix_map(submission_period, dei_map["period_map"]) or {
            "fiscal_period": "FY",
            "period_months": 12,
        }
        period_start, start_warn = px.sanitize_period_start(raw_start, period_end, period_meta["period_months"])
        if start_warn:
            warnings.append(start_warn)
        fiscal_year = int(period_end[:4])

        currency = px.match_prefix_map(presentation_currency, dei_map["currency_map"]) or "IDR"
        unit_scale = int(px.match_prefix_map(presentation_rounding, dei_map["rounding_scale_map"]) or 1)
        audit_status = px.match_prefix_map(audit_status_raw, dei_map["audit_status_map"]) or "unaudited"
        entity_scope = px.match_prefix_map(entity_scope_raw, dei_map["entity_scope_map"]) or "consolidated"

        fx_dec = px.parse_decimal(filing_fx_raw)
        fx_close, fx_source, fx_warn = px.validate_fx_rate(currency, fx_dec, dei_map)
        if fx_warn:
            warnings.append(fx_warn)

        # Deteksi sheet BS/PL/CF yang aktif (berisi angka)
        fmt_rules = dei_map["xlsx_sheet_format_regex"]
        active_formats: dict[str, str | None] = {"bs_format": None, "is_format": None, "cf_format": None}
        items: list[dict[str, Any]] = []
        seen_keys: set[tuple[str, str, str]] = set()
        unmapped_count = 0
        sort_idx = 0

        for sname in wb.sheetnames:
            st_type = _detect_statement_type(sname)
            if not st_type:
                continue
            ws = wb[sname]
            sheet_rows: list[tuple[str, str, Decimal]] = []
            for i, row in enumerate(ws.iter_rows(values_only=True)):
                if i < 5 or not row or len(row) < 4:
                    continue
                val = row[1]
                if not isinstance(val, (int, float)) or isinstance(val, bool):
                    continue
                label_id = str(row[0] or "").strip()
                label_en = str(row[3] or "").strip()
                if not (label_id or label_en):
                    continue
                dec_val = px.parse_decimal(val)
                if dec_val is None:
                    continue
                sheet_rows.append((label_id, label_en, dec_val))

            if not sheet_rows:
                continue

            if st_type == "balance_sheet" and active_formats["bs_format"] is None:
                active_formats["bs_format"] = _match_sheet_format(sname, fmt_rules["bs_format"])
            elif st_type == "income_statement" and active_formats["is_format"] is None:
                active_formats["is_format"] = _match_sheet_format(sname, fmt_rules["is_format"])
            elif st_type == "cash_flow" and active_formats["cf_format"] is None:
                active_formats["cf_format"] = _match_sheet_format(sname, fmt_rules["cf_format"])

            period_basis = "instant" if st_type == "balance_sheet" else "ytd"
            for label_id, label_en, raw_amount in sheet_rows:
                raw_key = label_en or label_id
                dedup_key = (st_type, raw_key, period_basis)
                if dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)

                account_code = px.resolve_alias(alias_lookup, "idx_xlsx", raw_key, taxonomy_type, accounting_standard)
                account = accounts_by_code.get(account_code) if account_code else None
                vtype = px.infer_value_type(account["value_type"] if account else None, raw_key, st_type)
                if vtype in {"percent", "ratio", "shares", "per_share", "count"}:
                    amount = raw_amount
                else:
                    amount = raw_amount * Decimal(unit_scale)

                if account_code is None:
                    unmapped_count += 1
                sort_idx += 10
                _, section_code = px.classify_statement_type(account, raw_key, period_basis)

                items.append(
                    {
                        "statement_type": st_type,
                        "section_code": section_code,
                        "account_code": account_code,
                        "raw_key": raw_key,
                        "raw_label": label_id or label_en,
                        "raw_amount": raw_amount,
                        "amount": amount,
                        "period_basis": period_basis,
                        "sort_order": account["sort_order"] if account else 1000 + sort_idx,
                        "is_total": raw_key.lower().startswith("total "),
                        "extra": {
                            "sheet": sname,
                            "label_en": label_en,
                        },
                    }
                )
    finally:
        wb.close()

    filed_at = f"{filed_date[:10]}T00:00:00+07:00" if filed_date else None
    company_profile = {
        "ticker": ticker,
        "company_name": company_name,
        "sector": sector,
        "subsector": subsector,
    }
    report = {
        "ticker": ticker,
        "fiscal_year": fiscal_year,
        "fiscal_period": period_meta["fiscal_period"],
        "period_start": period_start,
        "period_end": period_end,
        "period_months": period_meta["period_months"],
        "audit_status": audit_status,
        "entity_scope": entity_scope,
        "taxonomy_type": taxonomy_type,
        "is_sharia": False,
        "accounting_standard": accounting_standard,
        "bs_format": active_formats["bs_format"],
        "is_format": active_formats["is_format"],
        "cf_format": active_formats["cf_format"],
        "revision_no": 1,
        "is_restated": False,
        "is_latest": True,
        "currency": currency,
        "functional_currency": currency,
        "unit_scale": unit_scale,
        "fx_closing_rate": fx_close,
        "fx_average_rate": None,
        "fx_rate_source": fx_source,
        "source_type": "idx_xlsx",
        "source_url": str(xlsx_path),
        "file_hash": file_hash,
        "filed_at": filed_at,
        "raw_meta": {
            "xlsx_file": xlsx_path.name,
            "main_industry": main_industry,
            "presentation_rounding": presentation_rounding,
            "filing_fx_rate_raw": filing_fx_raw or None,
            "warnings": warnings,
        },
    }

    px.rescale_per_share_items(items, unit_scale, accounts_by_code, warnings)
    checks = px.run_accounting_checks(items)
    highlight = px.compute_highlight(report, items, warnings=warnings)
    return {
        "company_profile": company_profile,
        "report": report,
        "items": items,
        "highlight": highlight,
        "unmapped_items_count": unmapped_count,
        "checks": checks,
        "warnings": warnings,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("xlsx_path", nargs="?")
    parser.add_argument("--all-subfolders", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force", action="store_true", help="Paksa tulis ulang walau file_hash belum berubah")
    args = parser.parse_args()

    dei_map = px.load_json(MAPPINGS_DIR / "xbrl_dei_mapping.json")
    accounts_seed = px.load_json(MAPPINGS_DIR / "accounts_seed.json")
    aliases_seed = px.load_json(MAPPINGS_DIR / "account_aliases.json")
    accounts_by_code, alias_lookup = px.build_maps(accounts_seed, aliases_seed)

    if args.all_subfolders:
        paths = sorted(BASE_DIR.glob("*/*.xlsx"))
    elif args.xlsx_path:
        paths = [Path(args.xlsx_path)]
    else:
        raise SystemExit("Berikan path .xlsx atau gunakan --all-subfolders")

    parsed_list = [parse_xlsx_file(p, dei_map, accounts_by_code, alias_lookup) for p in paths]
    print(f"Parsed {len(parsed_list)} XLSX file(s):")
    print(f"{'Tick':<6} {'Tax':<14} {'Per':<8} {'Ccy':<4} {'Scale':>11} {'BS':<10} {'IS':<8} {'CF':<7} {'Map/Tot':>8} {'Chk':>4}  Warnings")
    print("-" * 112)
    for rec in parsed_list:
        r = rec["report"]
        ok = all(c[1] for c in rec["checks"])
        mapped = len(rec["items"]) - rec["unmapped_items_count"]
        print(
            f"{r['ticker']:<6} {r['taxonomy_type']:<14} {r['fiscal_year']}-{r['fiscal_period']:<2} "
            f"{r['currency']:<4} {r['unit_scale']:>11,} {str(r['bs_format']):<10} {str(r['is_format']):<8} {str(r['cf_format']):<7} "
            f"{mapped:>3}/{len(rec['items']):<4} {'OK' if ok else 'FAIL':>4}  {', '.join(rec['warnings'])}"
        )
        for lbl, cok, det in rec["checks"]:
            print(f"    [{'PASS' if cok else 'FAIL'}] {lbl}: {det}")

    if args.dry_run:
        print("\n[dry-run] Tidak ada perubahan ditulis ke DB.")
        return

    ids = px.write_batch_to_db(parsed_list, accounts_seed, aliases_seed, force=args.force)
    print(f"\nBerhasil memproses {len(ids)} laporan XLSX ke PostgreSQL!")


if __name__ == "__main__":
    main()
