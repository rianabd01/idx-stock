#!/usr/bin/env python3
"""Parser PDF bilingual resmi BBTN Q1 2026 (BTN_billingual_31 Mar 2026_release.pdf).

Mengekstrak langsung angka-angka kunci dari halaman 4-15 menggunakan pypdf + regex
(tanpa OCR karena PDF berbasis teks), memvalidasi persamaan akuntansi bank+syariah,
lalu menyimpan ke PostgreSQL dengan source_type = 'idx_pdf'.

Penggunaan:
    python fs_feature/parse_idx_pdf_bbtn.py --dry-run
    python fs_feature/parse_idx_pdf_bbtn.py
"""

from __future__ import annotations

import argparse
import re
import sys
from decimal import Decimal
from pathlib import Path
from typing import Any

from pypdf import PdfReader

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

import parse_idx_xbrl as px  # noqa: E402

MAPPINGS_DIR = BASE_DIR / "mappings"
DEFAULT_PDF = BASE_DIR / "BBTN" / "BTN_billingual_31 Mar 2026_release.pdf"


def _parse_id_num(token: str) -> Decimal:
    s = token.strip()
    neg = s.startswith("(") and s.endswith(")")
    if neg:
        s = s[1:-1].strip()
    if s in ("-", ""):
        return Decimal("0")
    s = s.replace(".", "").replace(",", ".")
    val = Decimal(s)
    return -val if neg else val


def _extract_first_value(text: str, pattern: str, label: str) -> Decimal:
    m = re.search(pattern, text, flags=re.IGNORECASE | re.DOTALL)
    if not m:
        raise ValueError(f"Tidak menemukan angka '{label}' dengan pola: {pattern}")
    return _parse_id_num(m.group(1))


def parse_bbtn_pdf(pdf_path: Path, accounts_by_code: dict) -> dict[str, Any]:
    file_hash = px.sha256_bytes(pdf_path.read_bytes())
    reader = PdfReader(str(pdf_path))
    p4 = reader.pages[3].extract_text() or ""
    p5 = reader.pages[4].extract_text() or ""
    p6 = reader.pages[5].extract_text() or ""
    p7 = reader.pages[6].extract_text() or ""
    p8 = reader.pages[7].extract_text() or ""
    p9 = reader.pages[8].extract_text() or ""
    p10 = reader.pages[9].extract_text() or ""
    p11 = reader.pages[10].extract_text() or ""
    p12 = reader.pages[11].extract_text() or ""
    p15 = reader.pages[14].extract_text() or ""

    unit_scale = 1_000_000  # "Disajikan dalam jutaan Rupiah"
    num_tok = r"(\(?[\d\.]+\)?)"

    cash = _extract_first_value(p4, rf"\bKAS\s+{num_tok}", "KAS")
    loans_conv_net = _extract_first_value(p5, rf"KREDIT YANG DIBERIKAN.*?{num_tok}\s+Pembiayaan/piutang syariah", "KREDIT NETO")
    # Extract total loans+sharia net directly right before TAGIHAN DERIVATIF
    loans_total_net = _extract_first_value(p5, rf"{num_tok}\s+[\d\.]+\s+TAGIHAN DERIVATIF", "TOTAL KREDIT+SYARIAH NETO")
    total_assets = _extract_first_value(p5, rf"TOTAL ASET\s+{num_tok}", "TOTAL ASET")

    giro_total = _extract_first_value(p6, rf"Giro Wadiah.*?{num_tok}\s+[\d\.]+\s+Tabungan", "GIRO TOTAL")
    tabungan_total = _extract_first_value(p6, rf"Tabungan Wadiah.*?{num_tok}\s+[\d\.]+\s+Deposito berjangka", "TABUNGAN TOTAL")
    deposito_total = _extract_first_value(p6, rf"Deposito berjangka.*?{num_tok}\s+[\d\.]+\s+Total simpanan dari nasabah", "DEPOSITO TOTAL")
    total_liab = _extract_first_value(p7, rf"TOTAL LIABILITAS\s+{num_tok}", "TOTAL LIABILITAS")

    temp_syirkah = _extract_first_value(p8, rf"TEMPORER\s+{num_tok}", "TOTAL DANA SYIRKAH TEMPORER")

    eq_parent = _extract_first_value(p9, rf"Kepada entitas induk\s+{num_tok}", "EKUITAS INDUK")
    eq_total = _extract_first_value(p9, rf"TOTAL EKUITAS\s+{num_tok}", "TOTAL EKUITAS")
    liab_temp_eq_total = _extract_first_value(p9, rf"DAN EKUITAS\s+{num_tok}", "TOTAL LIAB+SYIRKAH+EKUITAS")

    int_inc = _extract_first_value(p10, rf"Total Pendapatan Bunga dan.*?Bagi Hasil\s+{num_tok}", "PENDAPATAN BUNGA+BAGI HASIL")
    int_exp = _extract_first_value(p10, rf"Total Beban Bunga.*?dan Bonus\s+{num_tok}", "BEBAN BUNGA+BAGI HASIL")
    nii = _extract_first_value(p10, rf"Hasil - Neto\s+{num_tok}", "NII")

    op_inc = _extract_first_value(p11, rf"LABA OPERASIONAL\s+{num_tok}", "LABA OPERASIONAL")
    pbt = _extract_first_value(p11, rf"BEBAN PAJAK\s+{num_tok}\s+[\d\.]+\s+TAX EXPENSE", "LABA SEBELUM PAJAK")
    ni_total = _extract_first_value(p11, rf"LABA TAHUN BERJALAN\s+{num_tok}", "LABA TAHUN BERJALAN")
    ni_parent = _extract_first_value(p12, rf"Pemilik entitas induk\s+{num_tok}\s+[\d\.]+\s+Equity holders", "LABA INDUK")
    eps_basic = _extract_first_value(p12, rf"Dasar\s+{num_tok}", "EPS DASAR")
    ocf = _extract_first_value(p15, rf"dari Aktivitas Operasi\s+{num_tok}", "ARUS KAS OPERASI")

    # Sanity checks in reported unit (jutaan IDR)
    checks = [
        ("Assets == Liab + TempSyirkah + Equity", total_assets == total_liab + temp_syirkah + eq_total, f"{total_assets} vs {total_liab + temp_syirkah + eq_total}"),
        ("Assets == Printed Total L+ST+E", total_assets == liab_temp_eq_total, f"{total_assets} vs {liab_temp_eq_total}"),
        ("NII == IntInc - abs(IntExp)", nii == int_inc - abs(int_exp), f"{nii} vs {int_inc - abs(int_exp)}"),
        ("ProfitLoss == Parent (NCI=0)", ni_total == ni_parent, f"{ni_total} vs {ni_parent}"),
    ]

    # Scale helper
    def sc(v: Decimal) -> Decimal:
        return v * Decimal(unit_scale)

    raw_rows = [
        ("balance_sheet", "asset", "bk.cash", "Cash", "Kas", cash, "instant", True),
        ("balance_sheet", "asset", None, "LoansAndShariaFinancingNet", "Kredit dan pembiayaan/piutang syariah neto", loans_total_net, "instant", True),
        ("balance_sheet", "asset", "bs.total_assets", "TotalAssets", "Total aset", total_assets, "instant", True),
        ("balance_sheet", "liability", "bk.deposits_giro_third", "DemandDepositsInclWadiah", "Giro (termasuk wadiah)", giro_total, "instant", True),
        ("balance_sheet", "liability", "bk.deposits_saving_third", "SavingDepositsInclWadiah", "Tabungan (termasuk wadiah)", tabungan_total, "instant", True),
        ("balance_sheet", "liability", "bk.deposits_time_third", "TimeDeposits", "Deposito berjangka", deposito_total, "instant", True),
        ("balance_sheet", "liability", "bs.total_liabilities", "TotalLiabilities", "Total liabilitas", total_liab, "instant", True),
        ("balance_sheet", "temp_syirkah", "bk.temp_syirkah_funds", "TotalTemporarySyirkahFunds", "Total dana syirkah temporer", temp_syirkah, "instant", True),
        ("balance_sheet", "equity", "bs.total_equity_parent", "TotalEquityParent", "Total ekuitas pemilik entitas induk", eq_parent, "instant", True),
        ("balance_sheet", "equity", "bs.total_equity", "TotalEquity", "Total ekuitas", eq_total, "instant", True),
        ("balance_sheet", "equity", "bk.liab_temp_equity_total", "TotalLiabTempSyirkahEquity", "Total liabilitas, dana syirkah temporer dan ekuitas", liab_temp_eq_total, "instant", True),
        ("income_statement", "profit", "bk.interest_income", "InterestAndProfitSharingIncome", "Total pendapatan bunga dan bagi hasil", int_inc, "ytd", True),
        ("income_statement", "profit", "bk.interest_expense", "InterestProfitSharingBonusExpense", "Total beban bunga, bagi hasil dan bonus", abs(int_exp), "ytd", True),
        ("income_statement", "profit", "is.operating_income", "IncomeFromOperations", "Laba operasional", op_inc, "ytd", True),
        ("income_statement", "profit", "is.profit_before_tax", "IncomeBeforeTax", "Laba sebelum beban pajak", pbt, "ytd", True),
        ("income_statement", "profit", "is.net_income_total", "IncomeForThePeriod", "Laba periode berjalan", ni_total, "ytd", True),
        ("income_statement", "profit", "is.net_income_parent", "IncomeAttributableToParent", "Laba yang diatribusikan ke pemilik entitas induk", ni_parent, "ytd", True),
        ("income_statement", "profit", "is.eps_basic", "BasicEarningsPerShare", "Laba per saham dasar (Rupiah penuh)", eps_basic, "ytd", False),
        ("cash_flow", "op", "cf.operating", "NetCashFromOperatingActivities", "Kas neto dari aktivitas operasi", ocf, "ytd", True),
    ]

    items: list[dict[str, Any]] = []
    unmapped = 0
    for idx, (st, sec, code, raw_key, raw_label, raw_val, basis, is_tot) in enumerate(raw_rows):
        vtype = accounts_by_code[code]["value_type"] if code and code in accounts_by_code else "currency"
        norm_val = raw_val if vtype in {"percent", "ratio", "shares", "per_share", "count"} else sc(raw_val)
        if code is None:
            unmapped += 1
        items.append(
            {
                "statement_type": st,
                "section_code": sec,
                "account_code": code,
                "raw_key": raw_key,
                "raw_label": raw_label,
                "raw_amount": raw_val,
                "amount": norm_val,
                "period_basis": basis,
                "sort_order": (idx + 1) * 10,
                "is_total": is_tot,
                "extra": {"source": "pypdf_regex"},
            }
        )

    warnings = ["pdf_page11_header_typo:Year_Ended_December_31_actually_Q1_2026"]
    report = {
        "ticker": "BBTN",
        "fiscal_year": 2026,
        "fiscal_period": "Q1",
        "period_start": "2026-01-01",
        "period_end": "2026-03-31",
        "period_months": 3,
        "audit_status": "unaudited",
        "entity_scope": "consolidated",
        "taxonomy_type": "financesharia",
        "is_sharia": False,
        "accounting_standard": "PSAK",
        "bs_format": "liquidity",
        "is_format": "nature",
        "cf_format": "indirect",
        "revision_no": 1,
        "is_restated": False,
        "is_latest": True,
        "currency": "IDR",
        "functional_currency": "IDR",
        "unit_scale": unit_scale,
        "fx_closing_rate": None,
        "fx_average_rate": None,
        "fx_rate_source": None,
        "source_type": "idx_pdf",
        "source_url": str(pdf_path),
        "file_hash": file_hash,
        "filed_at": "2026-04-30T00:00:00+07:00",
        "raw_meta": {
            "pdf_file": pdf_path.name,
            "pages_parsed": [4, 5, 6, 7, 8, 9, 10, 11, 12, 15],
            "total_pages": len(reader.pages),
            "presentation_rounding": "Jutaan / In Million",
            "warnings": warnings,
        },
    }

    highlight = px.compute_highlight(report, items, warnings=warnings)
    highlight["extra_metrics"]["loans_conv_net"] = str(sc(loans_conv_net))
    highlight["extra_metrics"]["temporary_syirkah_funds"] = str(sc(temp_syirkah))

    return {
        "company_profile": {
            "ticker": "BBTN",
            "company_name": "PT Bank Tabungan Negara (Persero) Tbk",
            "sector": "Keuangan",
            "subsector": "Perbankan",
        },
        "report": report,
        "items": items,
        "highlight": highlight,
        "unmapped_items_count": unmapped,
        "checks": checks,
        "warnings": warnings,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf_path", nargs="?", default=str(DEFAULT_PDF))
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force", action="store_true", help="Paksa tulis ulang walau file_hash belum berubah")
    args = parser.parse_args()

    accounts_seed = px.load_json(MAPPINGS_DIR / "accounts_seed.json")
    aliases_seed = px.load_json(MAPPINGS_DIR / "account_aliases.json")
    accounts_by_code, _ = px.build_maps(accounts_seed, aliases_seed)

    parsed = parse_bbtn_pdf(Path(args.pdf_path), accounts_by_code)
    h = parsed["highlight"]
    print("=== PARSED BBTN PDF Q1 2026 ===")
    for lbl, ok, det in parsed["checks"]:
        print(f"  [{'PASS' if ok else 'FAIL'}] {lbl}: {det}")
    print(f"  total_assets : Rp{h['total_assets']/Decimal('1e12'):.2f} T")
    print(f"  nii          : Rp{h['net_interest_income']/Decimal('1e12'):.2f} T")
    print(f"  loans_net    : Rp{h['total_loans']/Decimal('1e12'):.2f} T")
    print(f"  dpk_total    : Rp{h['total_deposits']/Decimal('1e12'):.2f} T (CASA {h['casa_pct']}%)")
    print(f"  ni_parent    : Rp{h['net_income_parent']/Decimal('1e12'):.2f} T | EPS: Rp{h['eps_basic']}")
    print(f"  ocf          : Rp{h['operating_cash_flow']/Decimal('1e12'):.2f} T")

    if not all(c[1] for c in parsed["checks"]):
        raise SystemExit("BBTN accounting check gagal — batal tulis ke DB!")

    if args.dry_run:
        print("\n[dry-run] Tidak ada perubahan ditulis ke DB.")
        return

    ids = px.write_batch_to_db([parsed], accounts_seed, aliases_seed, force=args.force)
    if not ids:
        raise SystemExit(1)
    print(f"\nBerhasil memproses BBTN PDF ke PostgreSQL! report_id = {ids[0]}")


if __name__ == "__main__":
    main()
