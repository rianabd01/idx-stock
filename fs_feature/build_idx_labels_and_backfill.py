#!/usr/bin/env python3
"""Bangun kamus resmi label bilingual IDX (EN -> ID) dari 4 workbook XLSX resmi BEI
ditambah terjemahan manual 59 tag XBRL yang tidak muncul di template XLSX, lalu
backfill raw_label (ID) & extra.label_en (EN) di tabel financial_statement_items.

Output:
    fs_feature/mappings/idx_bilingual_labels.json
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

import openpyxl
import psycopg
from dotenv import load_dotenv
from psycopg.types.json import Jsonb

BASE_DIR = Path(__file__).resolve().parent
MAPPINGS_DIR = BASE_DIR / "mappings"
OUT_FILE = MAPPINGS_DIR / "idx_bilingual_labels.json"
ENV_FILE = BASE_DIR.parent / "apps" / "api" / ".env"

MANUAL_ID_OVERRIDES: dict[str, tuple[str, str]] = {
    "AllocationForGeneralReserves": ("Pembentukan cadangan umum", "Appropriation of general reserves"),
    "AllowanceForImpairmentLossesForCurrentAccountsWithOtherBanks": ("Cadangan kerugian penurunan nilai giro pada bank lain", "Allowance for impairment losses on current accounts with other banks"),
    "AllowanceForImpairmentOfTradeReceivables": ("Cadangan kerugian penurunan nilai piutang usaha", "Allowance for impairment of trade receivables"),
    "BalanceBeforeRestatementAtBeginningOfPeriod": ("Saldo awal periode sebelum penyajian kembali", "Beginning balance before restatement"),
    "BankLoanAmountInForeignCurrency": ("Pinjaman bank dalam mata uang asing", "Bank loans in foreign currency"),
    "CashAndCashEquivalentsCashFlows": ("Kas dan setara kas akhir periode", "Cash and cash equivalents at end of period"),
    "CashReceiptsFromTheRepaymentOfAdvancesAndLoansMadeToOtherPartiesOtherThanFinancing": ("Penerimaan kas dari pelunasan uang muka dan pinjaman pihak lain", "Cash receipts from repayment of advances and loans to other parties"),
    "ChangesInNonControllingInterestsDueToAcquisitionOfSubsidiaries": ("Perubahan KNP dari akuisisi entitas anak", "Changes in NCI from acquisition of subsidiaries"),
    "ChangesInNonControllingInterestsDueToDisposalOfADiscontinuedOperation": ("Perubahan KNP dari pelepasan operasi yang dihentikan", "Changes in NCI from disposal of discontinued operation"),
    "ChangesInNonControllingInterestsDueToDisposalOfSubsidiaries": ("Perubahan KNP dari pelepasan entitas anak", "Changes in NCI from disposal of subsidiaries"),
    "ChangesInNonControllingInterestsDueToEstablishmentOfSubsidiaries": ("Perubahan KNP dari pendirian entitas anak", "Changes in NCI from establishment of subsidiaries"),
    "ChangesInNonControllingInterestsDueToOtherTransactionsWithNonControllingInterests": ("Perubahan KNP dari transaksi lainnya dengan KNP", "Changes in NCI from other transactions with NCI"),
    "ChangesInNonControllingInterestsDueToPartialDisposalOfInterestsInSubsidiariesWithoutLossOfControl": ("Perubahan KNP dari pelepasan sebagian saham entitas anak tanpa kehilangan pengendalian", "Changes in NCI from partial disposal without loss of control"),
    "CorrectionOfPriorPeriodErrors": ("Koreksi kesalahan periode lalu", "Correction of prior period errors"),
    "CurrentMaturitiesOfNon-BankFinancialInstitutionsLoan": ("Pinjaman lembaga keuangan non-bank jatuh tempo dalam setahun", "Current maturities of non-bank financial institution loans"),
    "DeferredChargesOnLandrights": ("Beban ditangguhkan atas hak atas tanah", "Deferred charges on land rights"),
    "DistributionsOfCashDividends": ("Distribusi dividen kas", "Cash dividends distributed"),
    "DistributionsOfStockDividends": ("Distribusi dividen saham", "Stock dividends distributed"),
    "EliminationOfDeficitInConnectionWithQuasiReorganisation": ("Eliminasi defisit sehubungan dengan kuasi-reorganisasi", "Elimination of deficit from quasi-reorganization"),
    "EquityPositionBeginningOfThePeriod": ("Posisi ekuitas awal periode", "Equity at beginning of period"),
    "EquityPositionEndOfThePeriod": ("Posisi ekuitas akhir periode", "Equity at end of period"),
    "ExerciseOfConvertibleInstruments": ("Pelaksanaan instrumen konversi", "Exercise of convertible instruments"),
    "ExerciseOfWarrants": ("Pelaksanaan waran", "Exercise of warrants"),
    "FinishGoodsInventory": ("Persediaan barang jadi", "Finished goods inventory"),
    "ImpactOnTaxAmnestyAssets": ("Dampak pengampunan pajak atas aset", "Impact of tax amnesty assets"),
    "IncreaseDecreaseforAllowanceForImpairmentOfInventory": ("Kenaikan (penurunan) penyisihan penurunan nilai persediaan", "Increase (decrease) in allowance for impairment of inventory"),
    "IncreaseDecreaseInCustomersCurrentAccountsAndSavings": ("Kenaikan (penurunan) giro dan tabungan nasabah", "Increase (decrease) in customer current accounts and savings"),
    "IncreaseDecreaseInEquityThroughShareBasedPaymentTransactions": ("Perubahan ekuitas dari transaksi pembayaran berbasis saham", "Equity changes from share-based payment transactions"),
    "IncreaseDecreaseInEquityThroughTransactionsWithOwnersEquity": ("Perubahan ekuitas dari transaksi dengan pemilik", "Equity changes from transactions with owners"),
    "IncreaseDecreaseInEquityThroughTreasuryStockTransactions": ("Perubahan ekuitas dari transaksi saham tresuri", "Equity changes from treasury stock transactions"),
    "InitialAdoptionOfNewAndRevisedAccountingStandards": ("Penerapan awal standar akuntansi baru dan revisi", "Initial adoption of new and revised accounting standards"),
    "IssuanceOfCommonStocks": ("Penerbitan saham biasa", "Issuance of common shares"),
    "IssuanceOfConvertibleInstruments": ("Penerbitan instrumen konversi", "Issuance of convertible instruments"),
    "IssuanceOfPreferredStocks": ("Penerbitan saham preferen", "Issuance of preferred shares"),
    "LongTermNon-BankFinancialInstitutionsLoan": ("Pinjaman lembaga keuangan non-bank jangka panjang", "Long-term non-bank financial institution loans"),
    "OtherAdjustments": ("Penyesuaian lainnya", "Other adjustments"),
    "OtherBankdsDepositsRelatedParties": ("Simpanan dari bank lain pihak berelasi", "Deposits from other banks related parties"),
    "OtherComprehensiveIncome": ("Penghasilan komprehensif lain", "Other comprehensive income"),
    "OtherCostOfGoodSold": ("Beban pokok penjualan lainnya", "Other cost of goods sold"),
    "OtherEquityTransactions": ("Transaksi ekuitas lainnya", "Other equity transactions"),
    "PlacementOfFinancialAssetsAmortizedCostInvestments": ("Penempatan aset keuangan biaya perolehan diamortisasi", "Placement of amortized cost financial assets"),
    "ProfitLossChangesInEquity": ("Laba (rugi) periode berjalan (ekuitas)", "Profit (loss) for the period (equity)"),
    "PurcahsedFinishGoodsInventory": ("Pembelian persediaan barang jadi", "Purchased finished goods inventory"),
    "PurcahsedRawInventory": ("Pembelian persediaan bahan baku", "Purchased raw material inventory"),
    "RawInventory": ("Persediaan bahan baku", "Raw material inventory"),
    "RetrospectiveAdjustmentOfPSAKImplementation": ("Penyesuaian retrospektif penerapan PSAK", "Retrospective adjustment of PSAK implementation"),
    "SalesAndRevenueMoreThan10Percent": ("Pendapatan dari pelanggan lebih dari 10%", "Revenue from customers exceeding 10%"),
    "SavingsDeposits": ("Simpanan tabungan", "Savings deposits"),
    "ShortTermBankLoanAmountInForeignCurrency": ("Pinjaman bank jangka pendek dalam mata uang asing", "Short-term bank loans in foreign currency"),
    "StockIssuanceCosts": ("Biaya emisi saham", "Share issuance costs"),
    "StockOptionsExercised": ("Pelaksanaan opsi saham", "Stock options exercised"),
    "StockSubscriptionFromNonControllingInterests": ("Setoran modal dari kepentingan non-pengendali", "Capital subscription from non-controlling interests"),
    "TotalBankLoanGross": ("Jumlah pinjaman bank bruto", "Total gross bank loans"),
    "TradeReceivablesGross": ("Piutang usaha bruto", "Gross trade receivables"),
    "TradeReceivablesNet": ("Piutang usaha neto", "Net trade receivables"),
    "UnrealisedGainsLossesOnChangesInFairValueThroughOtherComprehensiveIncomeFinancialAssetsBeforeTax": ("Keuntungan (kerugian) belum direalisasi atas nilai wajar aset keuangan FVOCI sebelum pajak", "Unrealised gains (losses) on FVOCI financial assets before tax"),
    "UtilitiesExpenses": ("Beban utilitas", "Utilities expenses"),
    "VoluntaryChangesInAccountingPolicies": ("Perubahan sukarela kebijakan akuntansi", "Voluntary changes in accounting policies"),
    "WipInventory": ("Persediaan barang dalam proses", "Work in progress inventory"),
    "CurrentAccountsInterestExpense": ("Beban bunga - giro", "Interest expense - current accounts"),
    "TimeDepositsInterestExpense": ("Beban bunga - deposito berjangka", "Interest expense - time deposits"),
    "BorrowingsInterestExpense": ("Beban bunga - pinjaman yang diterima", "Interest expense - borrowings"),
    "OtherInterestIncome": ("Pendapatan bunga - lain-lain", "Interest income - others"),
    "OthersInterestExpenseInterestExpense": ("Beban bunga - lain-lain", "Interest expense - others"),
    "OtherShariaExpense": ("Beban syariah - lain-lain", "Other sharia expenses"),
}


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def extract_from_xlsx() -> dict[str, dict[str, str]]:
    labels: dict[str, dict[str, str]] = {}
    for xp in sorted(BASE_DIR.glob("*/*.xlsx")):
        wb = openpyxl.load_workbook(xp, data_only=True, read_only=True)
        for sname in wb.sheetnames:
            if not re.match(r"^\d{6,7}a?$", sname):
                continue
            for i, row in enumerate(wb[sname].iter_rows(values_only=True)):
                if i < 5 or not row or len(row) < 4:
                    continue
                lid = str(row[0] or "").strip()
                len_ = str(row[3] or "").strip()
                if lid and len_ and len(lid) > 2 and len(len_) > 2:
                    labels.setdefault(norm(len_), {"label_id": lid, "label_en": len_})
        wb.close()
    return labels


def main() -> None:
    by_norm = extract_from_xlsx()
    for raw_key, (lid, len_) in MANUAL_ID_OVERRIDES.items():
        by_norm[norm(raw_key)] = {"label_id": lid, "label_en": len_}

    out_payload = {
        "description": "Kamus resmi label bilingual BEI (EN -> ID) hasil ekstraksi dari 4 workbook XLSX resmi + 59 terjemahan tag XBRL tambahan.",
        "count": len(by_norm),
        "labels": by_norm,
    }
    OUT_FILE.write_text(json.dumps(out_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(by_norm)} bilingual labels to {OUT_FILE}")

    load_dotenv(ENV_FILE)
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError("DATABASE_URL tidak ditemukan")

    updated = 0
    still_missing: set[str] = set()
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT i.id, i.raw_key, i.extra
                FROM financial_statement_items i
                JOIN financial_reports r ON r.id = i.report_id
                WHERE r.source_type = 'idx_xbrl' AND i.account_code IS NULL
                """
            )
            rows = cur.fetchall()
            for item_id, raw_key, extra in rows:
                nk = norm(raw_key)
                hit = by_norm.get(nk) or by_norm.get("total" + nk)
                if not hit:
                    still_missing.add(raw_key)
                    continue
                new_extra = dict(extra or {})
                new_extra["label_en"] = hit["label_en"]
                cur.execute(
                    "UPDATE financial_statement_items SET raw_label = %s, extra = %s WHERE id = %s",
                    (hit["label_id"], Jsonb(new_extra), item_id),
                )
                updated += 1
        conn.commit()

    print(f"Backfilled {updated} / {len(rows)} unmapped idx_xbrl rows with Indonesian + English labels!")
    print(f"Still missing unique keys: {len(still_missing)} {sorted(still_missing)[:10]}")


if __name__ == "__main__":
    main()
