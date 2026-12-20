# PoC Laporan Keuangan BEI (`fs_feature`)

Folder ini membuktikan desain database di [fs_plan.md](../fs_plan.md) dan migrasi Alembic [20261219_0001_financial_statements.py](../apps/api/migrations/versions/20261219_0001_financial_statements.py) dengan sampel nyata dari **8 *entry point* taksonomi XBRL BEI** serta **file mapping eksplisit**.

## Struktur

```text
fs_feature/
  README.md
  samples/                    # 17 file sampel (fx_rates + 16 laporan/status dari 8 tipe IDX)
  mappings/
    accounts_seed.json        # Kamus akun kanonik (financial_accounts)
    account_aliases.json      # Mapping eksplisit raw_key -> account_code (financial_account_aliases)
    field_mapping.json        # Aturan eksplisit JSON -> kolom DB, unit_scale, FX, & highlights
  load_poc.py                 # Runner PoC 16 sampel (--dry-run & mode DB penuh + constraint tests)
  parse_idx_xbrl.py           # Parser XBRL resmi BEI (instance.zip, --all-subfolders)
  parse_idx_xlsx.py           # Parser fallback XLSX resmi BEI (FinancialStatement-*.xlsx)
  parse_idx_pdf_bbtn.py       # Parser PDF bilingual BBTN (pypdf + regex, tanpa OCR)
  sync_fx_and_backfill.py     # Seed kurs JISDOR Q1 2026 & backfill *_idr untuk seluruh emiten USD
```

## Cakupan LQ45 Q1 2026 Terverifikasi (`45/45`)

- **`40` `idx_xbrl`** (`instance.zip` — angka sudah satuan penuh, `unit_scale = 1`).
- **`4` `idx_xlsx`** (`BBCA`, `BUMI`, `TLKM`, `UNVR` — angka masih terskala, wajib dikali `unit_scale`).
- **`1` `idx_pdf`** (`BBTN` — 356 halaman text-extractable, **4/4 `[PASS]`** validasi akuntansi).
- **`15/15` emiten USD** sudah terkonversi ke `*_idr` memakai `bi_jisdor` (`closing_rate = 16999` per `2026-03-31`, `average_rate` estimasi `16834` bertanda `fx_avg_is_estimate = true`).
- **`0` emiten LQ45** kehilangan `total_assets` atau `net_income_parent`.

## Anomali Data Nyata BEI yang Tertangkap & Ditangani

1. **`INKP` (`idx_xbrl`)**: mengisi kurs `'16.99300'` (salah koma 1.000×) → ditolak validator `fx_sanity` & di-backfill `bi_jisdor` (`16999`).
2. **`UNVR` (`idx_xlsx`)**: mengisi `period_start = 2026-04-30 > period_end = 2026-03-31` → otomatis dikoreksi ke `2026-01-01` + warning.
3. **`TLKM` (`idx_xlsx`)**: mengisi `EPS = 4.39E-8` (terbagi `10^9`) → otomatis dikoreksi ke `Rp43,90` + warning.
4. **`BBCA` & `BBTN` (`financesharia`)**: memiliki Dana Syirkah Temporer → cek neraca memakai `Assets == Liab + TempSyirkah + Equity`.
5. **`BBTN` PDF halaman 11**: header copy-paste tertulis `Year Ended December 31` padahal angka adalah Q1 2026.

## Apa Saja yang Dibuktikan

1. **Multi-satuan (`unit_scale`)**: `BSDE` & `PANS` & `XCID`/`XCIS` (`1` penuh), `INCO` & `PGAS` & `TRIM` (`1_000`), `ICBP` & `CTRA` & `BBCA` & `BRIS` & `TUGU` & `BFIN` & `ADMF` (`1_000_000`), `TLKM` (`1_000_000_000`).
2. **Pengecualian normalisasi non-currency**: rasio (`bk.casa_pct`, `bk.npl_gross_pct`, `bk.lar_pct`) dan unit (`cic.units_outstanding`) **tidak** dikali `unit_scale`.
3. **Multi-mata uang & PSAK 221**: `INCO` & `PGAS` disimpan asli dalam `USD`, lalu `*_idr` dihitung dengan `fx_average_rate` (Laba Rugi) dan `fx_closing_rate` (Neraca) berdasarkan `fx_rates`.
4. **Regulasi & tipe khusus**:
   - Bank syariah (`BRIS`): `is_sharia = true`, `PSAK_SYARIAH`, `Dana Syirkah Temporer` (`bk.temp_syirkah_funds`).
   - Asuransi (`TUGU`): `PSAK_117` (`ins.service_revenue`, `ins.service_expense`, `ins.service_result`).
   - KIK/DIRE (`XCID`, `XCIS`): `NetAssetValue` (NAB) & `ParticipationUnitsOutstanding`, sekaligus membuktikan upsert stub `company_profiles` (karena `XCID` & `XCIS` belum ada di `company_vault`).
5. **Restatement versioning**: `TUGU` FY2025 `r1` (`is_latest=false`) → `r2` (`is_restated=true`, `is_latest=true`), plus negative test bahwa duplikat `is_latest=true` ditolak oleh `idx_fin_reports_latest`.
6. **Observabilitas pipeline**:
   - `TLKM` menyertakan 1 item catatan (`AcceleratedDepreciationPolicyNote`) yang sengaja belum dimapping untuk menguji `unmapped_items_count = 1`.
   - `MREI` dicatat sebagai `ingest_only: true` (`status = 'skipped'`) tanpa mengarang angka karena rilis FY2025 tertunda.

## Cara Menjalankan

```powershell
# 1. Uji transformasi & mapping tanpa menyentuh DB
python fs_feature/load_poc.py --dry-run

# 2. Pastikan role DB punya CREATE pada schema public, lalu jalankan migrasi
cd apps/api
alembic upgrade head

# 3. Jalankan PoC penuh ke PostgreSQL lokal
cd ../..
python fs_feature/load_poc.py
```

## Catatan Kejujuran Data

Semua angka finansial di `fs_feature/samples/` diambil dari ringkasan publik terverifikasi (`source_type: "manual"`), bukan hasil parsing `instance.zip` resmi IDX. File `fx_rates_sample.json` memakai kisaran JISDOR akhir Des 2025 dan Sep 2026; nilai `2025-06-30` (`16250`) dan `fx_average_rate` FY2025 (`16460`) ditandai sebagai placeholder PoC sampai worker seri harian BI/JISDOR terpasang.
