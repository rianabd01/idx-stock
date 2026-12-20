# Rencana Perbaikan Bug Laporan Keuangan (`bug_plan.md`)

> Baseline audit: **50 laporan resmi** (**7.154 baris akun**) lintas Neraca, Laba Rugi, Arus Kas, Perubahan Ekuitas, dan Catatan.
> Target kapasitas DB & API: **~900 emiten BEI × 5 tahun × 4 periode (~18.000 laporan, ~2,7 juta baris `financial_statement_items`)**.
> Tanggal: 2026-12-20

## 1. Ringkasan Audit & Prinsip Perbaikan

### Sudah Lolos 100%
- **Identitas Neraca (`50/50`)**: `Aset = Liabilitas + Dana Syirkah Temporer + Ekuitas`, `Lancar + Tidak Lancar = Total`, `Induk + KNP = Total Ekuitas` → **0 selisih**.
- **Rekonsiliasi Arus Kas (`50/50`)**: `OCF + ICF + FCF = Perubahan Kas`, `Awal + Perubahan + Kurs = Akhir`, dan `Akhir CF = Kas Neraca` → **0 selisih**.
- **Identitas Laba & Komprehensif (`50/50`)**: `Induk + KNP = Total` → **0 selisih**.
- **Duplikat akun per laporan**: **0** duplikat `raw_key`, `compactKey`, maupun `account_code` dalam satu `(report_id, statement_type)`.
- **Tanda kurung `(…)` IS/CF/BS**: termasuk 10 kasus pembalikan/restitusi (`TaxOnOtherComprehensiveIncome` negatif di `ASII`/`BBCA`/`BMRI`/`UNTR`, `OtherExpenses` negatif di `EXCL`, `PaymentsForCorporateIncomeTax` negatif di `MDKA`, `Interests paid` negatif di `UNVR`, `PaymentsOfBondsIssuanceCosts` negatif di `WIFI`, dll.) → **100% cocok** dengan penjumlahan induknya.
- **Paritas DB `financial_highlights` vs FE `computeMetrics.ts`**: **0 / 1.050** selisih (native + IDR).

### Prinsip Perbaikan
- **100% aturan generik taksonomi BEI & validasi matematis — nol hardcode/override subjektif per emiten.**
- **Satu sumber kebenaran (lean):** satu fungsi highlight (`compute_report_highlights`) dan satu helper `infer_value_type` dipakai bersama oleh API, parser, dan seeder — tidak mempertahankan kode hantu maupun rumus duplikat.
- **Data literal/anomali resmi sumber IDX (tidak di-hardcode per emiten):**
  - `ESSA` (`$1,09` per 1.000 saham) dan `BUMI` (`$0,07` per 1.000 saham) — tertulis literal demikian di filing resmi IDX.
  - `ELSA 2026-Q1` — typo dari file XBRL asli IDX (`OtherComprehensiveIncomeThatWillNotBeReclassifiedToProfitOrLossBeforeTax` ikut terisi nilai `ProfitLoss = Rp189,555 M`, padahal `ComprehensiveIncome = Rp189,555 M`).
  - `SMGR 2026-Q1` — filing XBRL menulis `0.0000012` dengan pembulatan `Jutaan`; aturan generik `× 1.000.000` menghasilkan `Rp1,20` (implied `67 miliar` saham, meleset `10×` dari `~6,75 miliar` saham beredar asli `SMGR` → seharusnya `~Rp11,90`), disebabkan typo 1 nol di file XBRL sumber `SMGR`.

---

## 2. Daftar Temuan (7 Bug / Miss Nyata + 1 Minor)

| ID | Prioritas | Dampak | Akar Masalah | File Terdampak |
|---|---|---|---|---|
| **B1** | Kritis | Skala EPS salah di **11 emiten** (`9` XBRL IDR terbagi `1.000`/`1.000.000`; `2` XLSX terkalikan `1.000.000`) | `parse_idx_xbrl.py` belum memiliki rescaling EPS berbasis `LevelOfRoundingUsedInFinancialStatements` + *implied shares* (seperti `TLKM` di XLSX). Di `parse_idx_xlsx.py`, EPS unmapped (`BBCA` Diluted `119 → 119.000.000`, `UNVR` Discontinued `23 → 23.000.000`) jatuh ke `vtype = "currency"` sehingga ikut dikali `unit_scale`. | [parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py), [parse_idx_xlsx.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xlsx.py) |
| **B2** | Kritis | **34 baris** EPS Dilusian & Operasi Dihentikan tampil `$0` / `Rp0` (atau kehilangan desimal) + `DilutedEarnings` terbulatkan jadi `0` pada **5 periode seed `AADI`** | [financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py#L480) fallback `vtype = row["account_value_type"] or "currency"` → `formatMoneyExact` membulatkan 0 desimal (`AADI`, `ADMR`, `ADRO`, `BRPT`, `BUMI`, `GOTO`, `MBMA`, `MEDC`, `PGAS`, `ANTM`, `BMRI`, `DEWA`, `ISAT`, `WIFI`, dll.). Seeder `AADI` memakai `Decimal("1")` untuk baris non-`per_share`. | [accounts_seed.json](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/mappings/accounts_seed.json), [account_aliases.json](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/mappings/account_aliases.json), [financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py), [seed_mock_aadi_q2.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/seed_mock_aadi_q2.py), [seed_aadi_2025.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/seed_aadi_2025.py) |
| **B3** | Tinggi | Rincian OCI hilang total pada **`AADI` (6 periode)** & **`BUMI`** (6 baris rincian tidak tampil & `OCI AfterTax` tanpa dropdown) | Di [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts#L418-L436), saat `OtherComprehensiveIncomeBeforeTax` langsung diikuti `OtherComprehensiveIncomeAfterTax` dengan `ociBucket.length === 0`, filter `ociSubtotals.filter((n) => !isOciTotal(n.item))` membuang node `BeforeTax` beserta seluruh anak rinciannya. | [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts) |
| **B4** | Tinggi | Urutan Neraca **`BBTN` PDF** salah parent (`Loans` masuk ke bawah `Total Liabilitas`, `DPK` masuk ke bawah `Dana Syirkah Temporer`) + ketidaksinkronan `account_code` (`BBTN` `TotalEquityParent` fallback ke `TotalEquity`) | [parse_idx_pdf_bbtn.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_pdf_bbtn.py#L112-L123) menaruh `LoansAndShariaFinancingNet` (Rp385,15 T) setelah `TotalAssets` dan `Giro/Tabungan/Deposito` (Rp392,57 T) setelah `TotalLiabilities`. Kode kanonik DB memakai `bs.total_equity_parent` & `bs.cash_and_equivalents`/`bk.cash`, sedangkan kode FE/BE mengecek `bs.equity_parent` / `bs.cash`. | [parse_idx_pdf_bbtn.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_pdf_bbtn.py), [computeMetrics.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/computeMetrics.ts), [financials_metrics.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/financials_metrics.py), [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts) |
| **B5** | Sedang | Subtotal `Laba dari operasi yang dilanjutkan` hilang pada **`MEDC`** (`$71,97M + $176K = $72,15M`) & **`UNVR`** (`Rp1,25T + Rp887,9M = Rp2,14T`) | [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts#L385-L389) selalu `continue` pada `isIsContinuingOps` meski terdapat `ProfitLossFromDiscontinuedOperations` non-nol. | [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts) |
| **B6** | Sedang | Tanda kurung `(…)` tidak konsisten di **`equity_change`** (8 emiten) & **`note`** | [formatters.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/formatters.ts): `DistributionsOfCashDividends` positif di `equity_change` (`AADI`, `ASII`, `BBNI`, `EMTK`, `ICBP`, `INDF`, `PWON`, `UNTR`) belum dibungkus `(…)`; `is.depreciation` pada `statementType === "note"` ikut dibalik jadi negatif sendirian karena masuk `CREDIT_ACCOUNT_CODES`. | [formatters.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/formatters.ts) |
| **B7** | Sedang | Rasio NPF di **`note`** (`BMRI`: `0,0098` & `0,0041`) tampil **`Rp0`** & berlabel Inggris; **4 grup** tag taksonomi perbankan punya `labelId` kembar (`Lain-lain` 3 tag termasuk `OtherShariaExpense`) | `NonPerformingFinancingGross/Net` belum terpetakan sebagai `percent` dan di XBRL BEI memakai `unit_ref="IDR"` (bukan `"pure"`), sehingga perlu dikonversi dari fraksi desimal (`× 100`). Pasangan saldo vs beban/pendapatan bunga (`CurrentAccounts`, `TimeDeposits`, `Borrowings`, `OtherInterestIncome`/`OthersInterestExpenseInterestExpense`/`OtherShariaExpense`) memakai `labelId` identik. | [accounts_seed.json](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/mappings/accounts_seed.json), [account_aliases.json](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/mappings/account_aliases.json), [parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py), [build_idx_labels_and_backfill.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/build_idx_labels_and_backfill.py) |
| **M1** | Minor | Normalisasi kunci tidak seragam | `compactKey` di [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts#L10) belum men-strip tanda kurung `()` seperti di `computeMetrics.ts` dan `FinancialStatementAccordion.tsx`. | [buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts) |

### Temuan Struktur DB & Skala 900 Emiten (`D1`–`D8`)

| ID | Prioritas | Dampak di 900 Emiten (~2,7 Juta Baris) | Akar Masalah | File Terdampak |
|---|---|---|---|---|
| **D1** | Kritis | Setiap `DELETE` re-ingest 1 emiten memicu **150 full sequential scan × 2,7 juta baris (405 juta scan)** | Kolom mati `parent_item_id` (0/7.204 baris terisi, 0 referensi kode) punya self-FK `ON DELETE CASCADE` **tanpa index** dengan trigger aktif (`RI_ConstraintTrigger`). | Migrasi Alembic baru (`20261220_0001`) |
| **D2** | Kritis | Baru ~15 pengguna paralel menabrak batas `max_connections = 100` PostgreSQL (`too many clients`) | [db.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/db.py#L10-L14) membuka `psycopg.connect` baru per HTTP request tanpa connection pool, padahal `FinancialsPage` menembak 8–10 request paralel per buka detail emiten. | [db.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/db.py), [main.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/main.py) |
| **D3** | Kritis | Batch 900 emiten = 135.000 round-trip dalam **1 transaksi raksasa** (1 error rollback 899 emiten + table bloat parah) | [parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py#L652-L857) memakai 1 transaksi untuk semua emiten, 1 `INSERT` per baris item, dan selalu `DELETE` + re-insert tanpa mengecek `file_hash`. | [parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py), [parse_idx_xlsx.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xlsx.py), [parse_idx_pdf_bbtn.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_pdf_bbtn.py) |
| **D4** | Kritis | Pemilihan `consolidated` vs `parent_only` acak & dropdown periode duplikat (`2026-Q1` 2×) | `idx_fin_reports_latest` menyertakan `entity_scope`, tetapi `get_financial_report_detail` & `list_issuers` tidak punya tie-breaker `entity_scope` dan `availablePeriods` tanpa `DISTINCT`. | [financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py) |
| **D5** | Kritis | Laporan IPO/ubah tahun buku BEI (4/5/7/8/10/11 bulan) ditolak DB, sedangkan typo `currency`/`fx_rate_source` lolos diam-diam | `CHECK (period_months IN (3,6,9,12))` terlalu sempit; `currency`, `functional_currency`, `fx_rate_source`, dan `period_start <= period_end` belum punya `CHECK` constraint. | Migrasi Alembic baru (`20261220_0001`) |
| **D6** | Tinggi | `GET /financials/highlights` mengeksekusi correlated `COUNT(*)` ke tabel 2,7 juta baris per baris hasil + 2 full scan `DISTINCT` | `financial_reports` belum menyimpan kolom `items_count`, sehingga [financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py#L248-L252) menghitung `COUNT(*)` live tiap request. | Migrasi Alembic baru (`20261220_0001`), [financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py), [parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py), seeder `AADI` |
| **D7** | Tinggi | Index duplikat ~100 MB + 85% NULL di `financial_statement_items`; `list_issuers` 900 lateral join & FK `financial_ingest_logs.report_id` belum terindeks optimal | `idx_fin_items_report_stmt` duplikat prefix unique key; `idx_fin_items_account` tidak partial; belum ada partial index official-latest untuk `list_issuers` & `financial_ingest_logs.report_id`. | Migrasi Alembic baru (`20261220_0001`) |
| **D8** | Sedang | Kurs periode selain `2026-Q1 USD` tidak tersinkron otomatis + `sector`/`subsector` kosong di `company_profiles` tak pernah terisi | [sync_fx_and_backfill.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/sync_fx_and_backfill.py#L38-L78) hardcode `16834` khusus `2026-Q1 USD`; `company_profiles` di `parse_idx_xbrl.py:L679` memakai `DO NOTHING`. | [sync_fx_and_backfill.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/sync_fx_and_backfill.py), [parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py) |

---

## 3. Rencana Implementasi Bertahap (Langkah 0–7)

### Langkah 0 — Migrasi Skema DB 900-Emiten & Connection Pool (D1, D2, D5, D6, D7)
- **Migrasi Alembic baru** (`apps/api/migrations/versions/20261220_0001_financials_scale_hardening.py`, revises `20261219_0002`, idempotent & memiliki `downgrade()`):
  - **Hapus kolom mati `parent_item_id` (D1):** `ALTER TABLE financial_statement_items DROP COLUMN IF EXISTS parent_item_id;` (menghapus 2 trigger FK self-referencing O(N²)).
  - **Tambah `items_count` di `financial_reports` (D6):** `ALTER TABLE financial_reports ADD COLUMN IF NOT EXISTS items_count integer NOT NULL DEFAULT 0 CHECK (items_count >= 0);` + backfill awal dari `financial_statement_items`.
  - **Perkuat & perbaiki constraint `financial_reports` (D5)** (sudah diverifikasi `0` baris eksisting yang melanggar):
    - Ganti `period_months IN (3, 6, 9, 12)` → `CHECK (period_months BETWEEN 1 AND 12)`.
    - Tambah `CHECK (period_start IS NULL OR period_start <= period_end)`.
    - Tambah `CHECK (currency ~ '^[A-Z]{3}$')` dan `CHECK (functional_currency ~ '^[A-Z]{3}$')`.
    - Tambah `CHECK (fx_rate_source IS NULL OR fx_rate_source IN ('bi_jisdor', 'bi_tx_mid', 'bi_tx_buy', 'bi_tx_sell', 'filing_disclosed'))`.
  - **Optimasi index untuk 2,7 juta baris & 900 lateral join (D7):**
    - `DROP INDEX IF EXISTS idx_fin_items_report_stmt;` lalu buat `CREATE INDEX IF NOT EXISTS idx_fin_items_report_stmt_id ON financial_statement_items (report_id, statement_type, id);` (menghilangkan index duplikat sekaligus menghindari in-memory sort di `get_financial_report_detail`).
    - Ganti `idx_fin_items_account` menjadi partial index `ON financial_statement_items (account_code) WHERE account_code IS NOT NULL` (hemat ~85% ukuran index).
    - Tambah partial index `idx_fin_reports_official_latest ON financial_reports (ticker, fiscal_year DESC, period_months DESC, (entity_scope <> 'consolidated'), id DESC) WHERE is_latest = true AND source_type IN ('idx_xbrl', 'idx_xlsx', 'idx_pdf')`.
    - Tambah partial index `idx_fin_ingest_logs_report_id ON financial_ingest_logs (report_id) WHERE report_id IS NOT NULL`.
    - *(Tidak membuat `idx_fin_reports_file_hash`: cek `file_hash` memakai unique index natural key `(ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)` yang sudah ada.)*
- **Connection Pool nol dependency baru (D2) — [db.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/db.py) & [main.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/main.py)**:
  - Pakai `sqlalchemy.pool.QueuePool` yang **sudah terpasang** di `requirements.txt` (`sqlalchemy>=2.0`, tanpa menambah dependency baru karena `psycopg_pool` belum terpasang) membungkus `psycopg.connect(DATABASE_URL, row_factory=dict_row)` dengan `pool_size=5, max_overflow=15, timeout=30, recycle=1800` (lazy init agar impor saat unit test tanpa `DATABASE_URL` tetap aman).
  - **Pertahankan kontrak transaksi `psycopg` di `get_connection()`:** wajib `try: yield conn; conn.commit(); except Exception: ...; raise; finally: conn.close()` supaya caller seperti `analytics_repository.track_source_visit` (yang tidak memanggil `conn.commit()` sendiri) tidak diam-diam di-rollback oleh `QueuePool` (`reset_on_return='rollback'`). Di blok `except`, cek `if conn.driver_connection.closed or conn.driver_connection.broken: conn.invalidate() else: conn.rollback()` agar error koneksi putus di tengah request tidak tertimpa `OperationalError` saat rollback dan tidak memicu traceback reset pool.
  - **Guard koneksi putus setelah restart PostgreSQL:** pasang listener SQLAlchemy `checkout` 4 baris di `db.py` (`if dbapi_conn.closed or dbapi_conn.broken: raise DisconnectionError()`, bawaan `psycopg 3`, nol query `SELECT 1` ekstra pada koneksi sehat).
  - Tambahkan FastAPI `lifespan` di [main.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/main.py) untuk memanggil `close_pool()` saat shutdown.

### Langkah 1 — Kamus Akun Kanonik & Helper Tunggal `infer_value_type` (B2, B7a)
- **[accounts_seed.json](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/mappings/accounts_seed.json)** & **[account_aliases.json](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/mappings/account_aliases.json)**:
  - Tambahkan 3 akun kanonik bertipe `per_share`:
    - `is.eps_diluted`
    - `is.eps_basic_discontinued`
    - `is.eps_diluted_discontinued`
    beserta alias untuk format `idx_xbrl` dan `idx_xlsx`.
  - Tambahkan akun kanonik `bk.npf_net_pct` (`value_type: "percent"`) dan tetapkan label final Indonesia/Inggris **langsung di `accounts_seed.json`** (single source of truth karena [financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py#L498) memprioritaskan `account_label_id`):
    - `bk.npl_gross_pct` → `Pembiayaan bermasalah (NPF) / NPL - bruto` / `Gross NPL / NPF ratio`
    - `bk.npf_net_pct` → `Pembiayaan bermasalah (NPF) - neto` / `Net NPF ratio`
  - Tambahkan alias `NonPerformingFinancingGross → bk.npl_gross_pct` dan `NonPerformingFinancingNet → bk.npf_net_pct` **khusus `idx_xbrl` saja** (tanpa alias `idx_xlsx` mati karena `parse_idx_xlsx.py` tidak mem-parse sheet `note`).
- **[financials_metrics.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/financials_metrics.py)** & **[financials_repository.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/repositories/financials_repository.py#L480)**:
  - Buat satu helper kecil bersama `infer_value_type(account_value_type, raw_key, statement_type, unit_ref=None)` di `financials_metrics.py` dan pakai ulang di `financials_repository.py`, `parse_idx_xbrl.py`, dan `parse_idx_xlsx.py`:
    - Jika `account_value_type` ada → kembalikan langsung.
    - Jika `raw_key` (lowercase) mengandung `"pershare"`/`"per share"` atau `unit_ref` berakhiran `"PerShares"` → `"per_share"`.
    - Jika **`statement_type == "note"`** dan `raw_key` cocok dengan regex nama penuh + batas kata (`nonperforming(financing|loan)|capitaladequacyratio|netinterestmargin|\bbopo\b`) → `"percent"` (**jangan** memakai substring pendek `"car"`/`"nim"` agar tag moneter seperti `CarryingAmountOfNonFinancialAssetLiability...` tidak salah tipe).
    - Selain itu → `"currency"`.
  - **Hardening query repository untuk 900 emiten (D4, D6):**
    - `list_issuers` (`L58`) & `get_financial_report_detail` (`L404`): tambahkan tie-breaker deterministik `ORDER BY r.fiscal_year DESC, r.period_months DESC, (r.entity_scope <> 'consolidated'), r.id DESC` agar periode terbaru selalu menang dan jika satu periode punya `consolidated` + `parent_only`, `consolidated` selalu menang.
    - `get_financial_report_detail` (`L449-461`): gunakan `SELECT DISTINCT fiscal_year, fiscal_period, period_months` untuk `availablePeriods` agar periode tidak pernah duplikat jika emiten punya dua `entity_scope`.
    - `list_financial_highlights` (`L248-252`): ganti correlated subquery `(SELECT COUNT(*) FROM financial_statement_items ...)` menjadi `r.items_count` langsung.

### Langkah 2 — Aturan Generik Skala EPS, Persentase, Guard FX & Hapus Duplikasi Highlight (B1, B2b, B7a)
- **[parse_idx_xlsx.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xlsx.py)**:
  - Pakai `infer_value_type` agar semua baris `per_share` **tidak dikali `unit_scale`** (otomatis memperbaiki `BBCA` Diluted `119.000.000 → 119` dan `UNVR` Discontinued `23.000.000 → 23`).
  - Jalankan rescaling EPS sebagai **post-pass** setelah seluruh baris `income_statement` terkumpul (menggunakan aturan generik *implied shares* yang sama seperti XBRL agar tidak bergantung pada urutan baris, mis. `TLKM`).
- **[parse_idx_xbrl.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_xbrl.py)**:
  - **Path import shared module:** tambahkan `sys.path.insert(0, str(REPO_ROOT / "apps" / "api"))` di awal `parse_idx_xbrl.py` agar `from app.core.financials_metrics import compute_report_highlights, infer_value_type` berhasil saat dijalankan dari root repo (otomatis ikut tersedia untuk `parse_idx_xlsx.py` dan `parse_idx_pdf_bbtn.py` yang mengimpor `parse_idx_xbrl as px`).
  - **Skala ingest 900 emiten (`write_batch_to_db`, D3, D6, D8):**
    - Commit `accounts_seed` + `aliases_seed` **sebelum** loop laporan (agar rollback laporan #1 tidak membatalkan insert `financial_accounts` baru), lalu bungkus setiap laporan dalam `try ... conn.commit() except Exception as exc: conn.rollback(); <catat financial_ingest_logs(status='failed', error_message=str(exc)) + commit>; continue` agar kegagalan 1 emiten tidak me-rollback maupun memutus batch 899 emiten lainnya.
    - Tambahkan flag CLI `--force` (default `False`) pada `parse_idx_xbrl.py`, `parse_idx_xlsx.py`, dan `parse_idx_pdf_bbtn.py` lalu teruskan `force=args.force` ke `write_batch_to_db(..., force: bool = False)`: cek `SELECT id, file_hash, items_count FROM financial_reports WHERE (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no) = (...)` (tepat pada natural unique key agar tidak salah skip antar revisi/scope); jika `not force` dan `file_hash` sudah identik serta `items_count == len(items)`, catat log `financial_ingest_logs` ber-`status = 'skipped'`, masukkan `existing_id` ke `report_ids`, commit, lalu lewati rewrite item & highlight agar re-run harian menghasilkan 0 bloat (dan jaga `if not ids: raise SystemExit(1)` di `parse_idx_pdf_bbtn.py` agar error DB tidak jatuh ke `IndexError` pada `ids[0]`).
    - Gunakan `cur.executemany(...)` untuk insert item per laporan (1 batch per emiten, bukan 150 round-trip loop) dan isi kolom `items_count = len(parsed["items"])` pada `INSERT` maupun `ON CONFLICT ... DO UPDATE SET items_count = EXCLUDED.items_count` di `financial_reports`.
    - Pada `company_profiles` (`L679`): ubah `ON CONFLICT (ticker) DO NOTHING` menjadi `DO UPDATE SET sector = COALESCE(NULLIF(company_profiles.sector, ''), EXCLUDED.sector), subsector = COALESCE(NULLIF(company_profiles.subsector, ''), EXCLUDED.subsector), updated_at = now()` agar sektor/subsektor kosong terisi tanpa menimpa profil lengkap.
  - **Guard FX & komputasi `*_idr` saat re-ingest (`write_batch_to_db`, baris 722–730 & 770–835):**
    - Pada `financial_reports` `DO UPDATE`: tambahkan `period_end = EXCLUDED.period_end`, `functional_currency = EXCLUDED.functional_currency`, `is_latest = EXCLUDED.is_latest`, gunakan `fx_closing_rate = COALESCE(EXCLUDED.fx_closing_rate, financial_reports.fx_closing_rate)`, `fx_rate_source = COALESCE(EXCLUDED.fx_rate_source, financial_reports.fx_rate_source)`, dan ubah klausa akhir menjadi `RETURNING id, fx_closing_rate, fx_average_rate`.
    - Jika `(persisted_fx_close, persisted_fx_avg)` dari `RETURNING` berbeda dari nilai awal di `report`, hitung ulang `h = compute_highlight(...)` memakai kurs yang tersimpan (sambil mempertahankan key tambahan pada `parsed["highlight"]["extra_metrics"]`), sehingga: (a) bila nilai `revenue`/`assets` berubah saat revisi filing USD, 4 kolom `*_idr` ikut dihitung segar (bukan angka basi dari `COALESCE`), (b) `fx_status` otomatis `"ok"` bila kurs DB sudah ada, (c) `extra_metrics` dari parser khusus seperti `BBTN` tetap utuh, dan (d) pada `financial_highlights` `DO UPDATE`, `extra_metrics = COALESCE(financial_highlights.extra_metrics, '{}'::jsonb) || EXCLUDED.extra_metrics` menjaga `fx_avg_is_estimate` tanpa pernah menimpa `fx_status` jadi `"missing_period_fx_rate"`.
  - **Hapus rumus highlight lama (`compute_highlight`, baris 244–337) & lengkapi kolom SQL (`L773-835`):**
    - Ubah `compute_highlight(report, items, warnings)` menjadi wrapper tipis yang mengelompokkan `items` per `statement_type`, memanggil [compute_report_highlights](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/financials_metrics.py#L222), lalu menggabungkan metadata report (`ticker`, `fiscal_year`, `fiscal_period`, `period_months`, `period_end`, `taxonomy_type`, `currency`) + `extra_metrics` (`fx_status = "ok"` hanya jika `currency == "IDR"` atau `fx_close` & `fx_avg` keduanya non-`None`, selain itu `"missing_period_fx_rate"`; plus `warnings`) agar kontrak dengan `write_batch_to_db`, `parse_idx_xlsx.py`, `parse_idx_pdf_bbtn.py`, dan `sync_fx_and_backfill.py` selaras 100%.
    - Tambahkan kolom **`operating_income`** dan **`ebitda`** ke `INSERT INTO financial_highlights` dan `DO UPDATE` di `write_batch_to_db` (`L773-835`) supaya kedua kolom tersebut terisi langsung saat ingest.
  - Baca `rounding_scale` dari `LevelOfRoundingUsedInFinancialStatements` (`Satuan Penuh = 1`, `Ribuan = 1.000`, `Jutaan = 1.000.000`, `Miliaran = 1.000.000.000`).
  - Jalankan rescaling EPS sebagai **post-pass** setelah seluruh baris `income_statement` terkumpul dengan **aturan matematis generik** untuk item `per_share`:
    - Basis pembanding `NI` (lewat helper bersama `rescale_per_share_items` dengan normalisasi `compact_key(raw_key)` pada item `income_statement` agar kompatibel untuk XBRL maupun XLSX): untuk EPS operasi dilanjutkan gunakan `^(total)?profitlossfromcontinuingoperations$` bila ada & `!= 0` (fallback ke `is.net_income_parent`) supaya laporan dengan operasi dihentikan seperti `UNVR` tidak memakai laba gabungan; untuk EPS operasi dihentikan (`"discontinued" in raw_key.lower()`) gunakan `^(total)?profitlossfromdiscontinuedoperations$`.
    - Jika `rounding_scale > 1` **DAN** `raw_eps != 0` **DAN** `NI is not None` **DAN** `NI != 0` **DAN** `|NI / raw_eps| > 2e12` **DAN** `1e6 <= |NI / (raw_eps * rounding_scale)| <= 2e12`:
      - Set `amount = raw_amount * rounding_scale`.
      - Tetap simpan `raw_amount` asli untuk audit.
      - Tambahkan warning `rescaled_per_share:<raw_key>:<raw_amount>-><amount>`.
    - *Cakupan terverifikasi (0 false positive):* otomatis menangkap tepat **11 baris** (`AKRA`, `AMRT`, `BBRI`, `EMTK`, `EXCL` basic+diluted, `JPFA`, `KLBF`, `PWON`, `SMGR`, `TLKM`) tanpa menyentuh `GOTO`, `DEWA`, `ESSA`, `BUMI`, maupun emiten USD lainnya (dengan catatan `SMGR` tetap tercatat sebagai anomali sumber XBRL di Bagian 1).
  - Untuk konversi `percent` pada `idx_xbrl`: batasi hanya pada tag rasio fraksi XBRL terverifikasi (`bk.npl_gross_pct`, `bk.npf_net_pct`) dengan guard **`0 < |raw_amount| < 0.25`** → `amount = raw_amount * 100` (mis. `0,0098 → 0,98` dan `0,0041 → 0,41`) dan tambahkan komentar `shortcut: asumsi rasio NPF/NPL XBRL BEI memakai fraksi desimal (< 0.25), upgrade bila ada emiten melapor > 25% atau skala persen langsung`. **Jangan** mensyaratkan `unitRef == "pure"` (karena XBRL BEI memakai `unit_ref="IDR"`, `decimals="INF"`) dan jangan memakai batas `< 1` secara buta untuk semua rasio persen.
- **[seed_mock_aadi_q2.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/seed_mock_aadi_q2.py)** & **[seed_aadi_2025.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/seed_aadi_2025.py)**:
  - **Tidak perlu** menambah fallback `"pershare"` manual — begitu `is.eps_diluted` terdaftar di `financial_accounts` (Langkah 1), `COALESCE(a.value_type, 'currency')` otomatis mengembalikan `'per_share'` (6 desimal).
  - Hapus blok kalkulasi highlight manual yang duplikat di kedua seeder dan ganti dengan pemanggilan [compute_report_highlights](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/financials_metrics.py#L222) (~200+ baris terhapus), upsert `financial_highlights` dengan `ON CONFLICT (report_id) DO UPDATE`, serta isi `items_count` pada `INSERT` maupun `DO UPDATE SET items_count = EXCLUDED.items_count` di `financial_reports`. Khusus di `seed_mock_aadi_q2.py`, tetap salin `extra_metrics` dari `financial_highlights` milik `base` `AADI 2026-Q1` (tanpa key `is_mock`, sehingga `fx_avg_is_estimate: true` tetap terjaga).
- **[sync_fx_and_backfill.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/sync_fx_and_backfill.py) & [backfill_highlights.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/backfill_highlights.py) (D8):**
  - Pastikan kurs boundary `2025-12-31 = 16669` dan `2026-03-30/31` (`16993`/`16999`) tercatat di `fx_rates`, lalu sinkronkan kurs secara generik untuk **seluruh** `financial_reports` ber-`currency <> 'IDR'` yang `fx_closing_rate IS NULL` atau `fx_average_rate IS NULL` (tanpa hardcode `16834` maupun filter `2026-Q1` saja, dan tanpa menyentuh laporan yang kedua kursnya sudah terisi seperti `AADI 2025-Q1..FY`):
    - `fx_closing_rate`: kurs `bi_jisdor` terakhir dalam jendela libur 10 hari **`rate_date BETWEEN period_end - INTERVAL '10 days' AND period_end`** untuk `(currency, 'IDR')` (pertahankan kurs filing via `COALESCE(fx_closing_rate, ...)`).
    - `fx_average_rate`: jika `fx_rates` punya `>= 3` data dalam `[period_start, period_end]`, gunakan `AVG(rate)` (`fx_avg_is_estimate = false`); jika hanya tersedia titik batas (`period_start IS NOT NULL`), gunakan midpoint kurs penutupan dalam jendela 10 hari **`period_start - INTERVAL '10 days' AND period_start`** dan **`period_end - INTERVAL '10 days' AND period_end`** (menghasilkan tepat `(16669 + 16999) / 2 = 16834` untuk `2026-Q1 USD`, dengan `fx_avg_is_estimate = true`), sambil mempertahankan kurs yang sudah ada via `COALESCE(fx_average_rate, ...)`. Tetap **tanpa fallback** (biarkan `NULL`) jika mata uang/periode tidak punya kurs dalam jendela 10 hari di `fx_rates`.
    - Saat memperbarui `financial_highlights`: set `fx_status = 'ok'` hanya bila `fx_close IS NOT NULL AND fx_avg IS NOT NULL` (selain itu `'missing_period_fx_rate'`), dan hanya perbarui `fx_avg_is_estimate` bila `fx_average_rate` memang baru diisi (bukan menimpa metadata laporan yang sudah punya kurs).
  - Di `backfill_highlights.py` (`L90-107`): jadikan `financial_reports.fx_closing_rate` / `fx_average_rate` sebagai prioritas utama (fallback ke `hl_fx_*_rate_used` hanya bila kolom di `financial_reports` `NULL`) agar koreksi kurs di `financial_reports` tidak tertahan oleh nilai lama di `financial_highlights`.

### Langkah 3 — Perbaikan Urutan Neraca `BBTN` PDF & Sinkronisasi Kode Akun (B4)
- **[parse_idx_pdf_bbtn.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/parse_idx_pdf_bbtn.py#L112-L123)**:
  - Pindahkan `LoansAndShariaFinancingNet` ke **sebelum** `TotalAssets` (bagian Aset).
  - Pindahkan `DemandDepositsInclWadiah`, `SavingDepositsInclWadiah`, dan `TimeDeposits` ke **sebelum** `TotalLiabilities` (bagian Liabilitas, tidak lagi masuk ke bawah `Dana Syirkah Temporer`).
  - Hapus override manual `total_loans`, `total_deposits`, `casa_pct` (dan variabel `dpk_total_norm`/`casa_total_norm`/`casa_pct` yang tidak dipakai lagi di `L157-160, L201-203`) supaya hasil ingest `parse_idx_pdf_bbtn.py` langsung identik dengan `compute_report_highlights`, `backfill_highlights.py`, dan FE `computeMetrics.ts` (tidak saling timpa).
  - *Ekspektasi rollup `BBTN` PDF:* karena ekstraksi `BBTN` berasal dari PDF ringkas (tanpa pos kecil seperti penempatan BI/surat berharga), jumlah anak di bawah `TotalAssets` (`387,38 T` vs `517,54 T`) dan `TotalLiabilities` (`392,57 T` vs `450,80 T`) memang **tidak 100% sama** — perbaikan ini bertujuan memastikan posisi parent benar, bukan memaksakan jumlah parsial sama dengan total.
- **[computeMetrics.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/computeMetrics.ts)**, **[financials_metrics.py](file:///C:/Users/Rian/Documents/project/idx-stock/apps/api/app/core/financials_metrics.py)**, & **[buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts)**:
  - Ganti langsung kode akun hantu `bs.equity_parent` → `bs.total_equity_parent` (plus dukung `rawKey` `TotalEquityParent`).
  - Ganti langsung kode akun hantu `bs.cash` → `bs.cash_and_equivalents` (plus `bk.cash` untuk perbankan) — jangan simpan string typo lama.

### Langkah 4 — Perbaikan Tree Laba Rugi (B3, B5, M1)
Di **[buildStatementTree.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/buildStatementTree.ts)**:
- **Unwrap OCI `BeforeTax → AfterTax` (B3)**: saat `isOciTotal(it)` bertemu `ociBucket.length === 0`, jangan buang node `BeforeTax`; unwrap anak-anaknya:
  ```ts
  const prevOci =
    ociSubtotals.length > 0 && ociBucket.length === 0
      ? ociSubtotals.flatMap((n) => (isOciTotal(n.item) ? n.children : [n]))
      : ociSubtotals;
  ```
- **Subtotal Operasi Dilanjutkan (B5)**: cek `hasNonZeroDiscontinued` terlebih dahulu pada `items`. Jika ada `ProfitLossFromDiscontinuedOperations` non-nol (`MEDC`, `UNVR`), bungkus `ProfitLossFromContinuingOperations` sebagai node subtotal (`bucket = [node]`); jika tidak ada, tetap dilewati (`continue`) agar tidak membuat wrapper redundan.
- **Seragamkan `compactKey` (M1)**: ubah regex menjadi `/[\s,()_-]+/g` agar konsisten dengan `computeMetrics.ts` dan `FinancialStatementAccordion.tsx`.

### Langkah 5 — Konsistensi Tanda Kurung di `equity_change` & `note` (B6)
Di **[formatters.ts](file:///C:/Users/Rian/Documents/project/idx-stock/apps/web/src/modules/financials/components/formatters.ts)**:
- Ubah 1 baris import `L1` dari `@/lib/locales` → `../../../lib/locales` agar `formatters.ts` bisa dikompilasi `tsc --module CommonJS` dan diuji langsung oleh Node tanpa memasang test framework tambahan.
- Tambahkan `EQ_DEDUCTION_RE` untuk `statementType === "equity_change"` yang dibatasi pada tag pengurang searah (`DistributionsOfCashDividends`, `DistributionsOfStockDividends`, `StockIssuanceCosts`) agar pengurang ekuitas yang tersimpan positif tampil dalam kurung `(…)`.
  - *Catatan keterbatasan sadar:* `ChangesInNonControllingInterestsDueToDisposalOfSubsidiaries` (positif di `BMRI` 2026-Q1 walau mengurangi ekuitas) sengaja **tidak** dimasukkan ke `EQ_DEDUCTION_RE` karena sifatnya bisa dua arah (jika anak perusahaan berekuitas negatif). Solusi jangka panjang yang lebih ideal adalah membaca atribut `xbrli:balance` langsung dari XSD taksonomi.
- Jangan terapkan `CREDIT_ACCOUNT_CODES` bila `item.statementType === "note"` sehingga `is.depreciation` pada rincian biaya produksi di `note` tampil konsisten dengan komponen biaya lainnya.

### Langkah 6 — Label Kamus Taksonomi Perbankan di `note` (B7b)
Di **[build_idx_labels_and_backfill.py](file:///C:/Users/Rian/Documents/project/idx-stock/fs_feature/build_idx_labels_and_backfill.py)** (+ regenerasi `fs_feature/mappings/idx_bilingual_labels.json`):
- Label `NonPerformingFinancingGross` / `NonPerformingFinancingNet` **tidak** ditaruh di `MANUAL_ID_OVERRIDES` (menghindari dead code karena keduanya sudah dipetakan ke `account_code` di Langkah 1 dan `build_idx_labels_and_backfill.py` hanya meng-update baris `WHERE i.account_code IS NULL`).
- Tambahkan override bilingual ke `MANUAL_ID_OVERRIDES` untuk mendisambiguasi tag resmi taksonomi perbankan BEI (termasuk tag ketiga untuk `"Lain-lain"`, yaitu `OtherShariaExpense`):
  - `CurrentAccountsInterestExpense` → `Beban bunga - giro` / `Interest expense - current accounts`
  - `TimeDepositsInterestExpense` → `Beban bunga - deposito berjangka` / `Interest expense - time deposits`
  - `BorrowingsInterestExpense` → `Beban bunga - pinjaman yang diterima` / `Interest expense - borrowings`
  - `OtherInterestIncome` → `Pendapatan bunga - lain-lain` / `Interest income - others`
  - `OthersInterestExpenseInterestExpense` → `Beban bunga - lain-lain` / `Interest expense - others`
  - `OtherShariaExpense` → `Beban syariah - lain-lain` / `Other sharia expenses`

### Langkah 7 — Test Permanen (Zero New Dependency) & Urutan Pipeline Re-Ingest DB (Idempotent)
1. **Tambahkan test permanen di repo** tanpa memasang dependency baru (Python pakai stdlib `unittest` karena `pytest` tidak terpasang di Python global; Frontend pakai `node:test` + `node:assert/strict` lewat `tsc` lokal ke `os.tmpdir()` karena `apps/web` tidak memasang `vitest`/`jest` dan `tsconfig.json` mengompilasi semua `src/**/*.ts`):
   - **Python** (`apps/api/tests/test_financials_parsing.py`, dijalankan via `python -m unittest tests/test_financials_parsing.py` dari `apps/api`): uji `infer_value_type` (termasuk `CarryingAmount...` tetap `"currency"`), post-pass `rescaled_per_share` (`GOTO` tak tersentuh, `AKRA`/`BBRI`/`TLKM` tepat), konversi fraksi `percent` NPF (`0.0098 → 0.98`, nilai `>= 0.25` tak dikali 100), tie-breaker `entity_scope` (`consolidated` di atas `parent_only`) + `DISTINCT availablePeriods` (pakai `FakeConn`), `file_hash` skip pada natural key vs `--force`, kontrak auto-commit/rollback `get_connection()` pada `QueuePool`, dan jendela 10 hari anti-fallback `sync_fx_and_backfill.py`. Tidak mengimpor `app.routers.auth`.
   - **Frontend** (`apps/web/scripts/test-financials.mjs`, di luar `src/` sehingga aman dari `next build`/`tsc --noEmit`, dijalankan via `node scripts/test-financials.mjs` dari `apps/web`): mengompilasi `buildStatementTree.ts` + `formatters.ts` ke `os.tmpdir()` dengan memanggil `process.execPath` langsung ke `node_modules/typescript/bin/tsc` (hindari `.cmd` agar bebas error `EINVAL` di Node >= 22 Windows), lalu menguji unwrap OCI (`AADI`/`BUMI`), `Continuing + Discontinued` (`MEDC`/`UNVR`), tanda kurung `equity_change` (`DistributionsOfCashDividends`), dan pengecualian `note` (`is.depreciation`).
2. **Jalankan migrasi DB + pipeline re-ingest & backfill DB** (`alembic upgrade head` terlebih dahulu; gunakan `--force` agar 45 file yang `file_hash`-nya sama tetap diparse ulang dengan parser baru; lalu uji 1× run tanpa `--force` untuk membuktikan `file_hash` skip bekerja):

```powershell
# 1. Migrasi skema DB (dari apps/api)
Set-Location C:\Users\Rian\Documents\project\idx-stock\apps\api
python -m alembic upgrade head

# 2. Regenerasi kamus & re-ingest paksa (--force) dari root repo
Set-Location C:\Users\Rian\Documents\project\idx-stock
python fs_feature/build_idx_labels_and_backfill.py
python fs_feature/parse_idx_xbrl.py --all-subfolders --force
python fs_feature/parse_idx_xlsx.py --all-subfolders --force
python fs_feature/parse_idx_pdf_bbtn.py --force
python fs_feature/sync_fx_and_backfill.py

# 3. Uji file_hash skip (tanpa --force, harus skipped semua & 0 bloat)
python fs_feature/parse_idx_xbrl.py --all-subfolders

# 4. Re-seed AADI & backfill highlights (dari apps/api agar .env memuat DATABASE_URL)
Set-Location C:\Users\Rian\Documents\project\idx-stock\apps\api
python ..\..\fs_feature\seed_mock_aadi_q2.py
python ..\..\fs_feature\seed_aadi_2025.py
python ..\..\fs_feature\backfill_highlights.py
python ..\..\fs_feature\backfill_highlights.py  # uji idempotensi 2x
```

> *Catatan FX multi-periode:* `sync_fx_and_backfill.py` kini generik untuk semua mata uang/periode yang kursnya tersedia di `fx_rates`, dan tetap **tanpa fallback** bila periode/mata uang belum memiliki kurs di `fx_rates`.

---

## 4. Checklist Verifikasi & Kriteria Selesai

- [x] Migrasi DB & skala 900 emiten:
  - [x] `python -m alembic upgrade head` lulus (`20261220_0001_financials_scale_hardening`); `parent_item_id` hilang dari `financial_statement_items`, `items_count` akurat di seluruh 50 laporan resmi (`items_count == COUNT(*)`).
  - [x] Index terverifikasi di `pg_indexes`: `idx_fin_items_report_stmt` dihapus; `idx_fin_items_report_stmt_id`, partial `idx_fin_items_account`, `idx_fin_reports_official_latest`, dan `idx_fin_ingest_logs_report_id` aktif (tanpa `idx_fin_reports_file_hash` yang mubazir).
  - [x] Constraint `financial_reports` aktif (`period_months BETWEEN 1 AND 12`, `period_start <= period_end`, `currency ~ '^[A-Z]{3}$'`, `fx_rate_source`).
  - [x] Connection pool (`QueuePool`) di `db.py` terverifikasi (10 request paralel via `TestClient`/thread memakai ulang koneksi pool, auto-commit pada `get_connection()` menjaga `POST /analytics/source`, listener `checkout` menangani koneksi putus, `close_pool()` dipanggil di lifespan shutdown).
  - [x] `parse_idx_xbrl.py --all-subfolders` (tanpa `--force`) men-skip semua 40 file yang belum berubah (`status = 'skipped'`, `0` rewrite item).
- [x] `python -m py_compile` lulus (`exit 0`) pada seluruh file Python yang diubah.
- [x] Test permanen baru lulus: `python -m unittest tests/test_financials_parsing.py` (dari `apps/api`) dan `node scripts/test-financials.mjs` (dari `apps/web`).
- [x] Audit ulang **50 laporan resmi**:
  - [x] `0` baris EPS atau NPF dengan `valueType` salah.
  - [x] `0` bug skala EPS pada `AKRA`, `AMRT`, `BBRI`, `EMTK`, `EXCL`, `JPFA`, `KLBF`, `PWON`, `TLKM`, `BBCA`, `UNVR`; `GOTO`, `DEWA`, `ESSA`, `BUMI` tidak tersentuh; `SMGR` menghasilkan `Rp1,20` sesuai aturan generik `× 1.000.000` (tercatat sebagai anomali typo 1 nol sumber XBRL `SMGR` di Bagian 1).
  - [x] `AADI` (6 periode) & `BUMI`: `0` baris OCI hilang; semua 6 periode `AADI` memiliki `DilutedEarnings` non-nol.
  - [x] `MEDC` & `UNVR`: `Laba Operasi Dilanjutkan + Laba Operasi Dihentikan = Jumlah Laba` (`diff = 0`).
  - [x] `BBTN`: `Loans` di bawah `Total Aset`, `Giro/Tabungan/Deposito` di bawah `Total Liabilitas`, `Dana Syirkah Temporer` tanpa anak DPK; angka `total_deposits`/`casa_pct` hasil `parse_idx_pdf_bbtn.py` langsung identik dengan `backfill_highlights.py` dan FE `computeMetrics.ts` (catatan: selisih jumlah parsial anak `BBTN` PDF `387,38 T` vs `517,54 T` dan `392,57 T` vs `450,80 T` memang diharapkan karena ekstraksi PDF ringkas).
  - [x] **`BMRI` NPF via `/financials/BMRI`**: `NonPerformingFinancingGross = 0.98` (`valueType="percent"`, `amountIdr=None`) dan `NonPerformingFinancingNet = 0.41` (`valueType="percent"`, `amountIdr=None`), bukan `0.0098` atau `Rp0`.
  - [x] **Zero false-positive `valueType`**: pastikan `0` baris `balance_sheet` / `income_statement` / `cash_flow` (khususnya `CarryingAmount...`) ikut berubah menjadi `"percent"`.
  - [x] **FX preservation setelah Langkah 7**: pastikan `AADI 2026-Q1` & `2026-Q2` tetap memiliki `fxClosingRateUsed = 16999`, `fxAverageRateUsed = 16834`, dan `fxAvgIsEstimate = true`; `AADI 2025-Q1..FY` tetap mempertahankan kurs masing-masing; dan re-ingest `parse_idx_xbrl.py` tanpa `sync_fx_and_backfill.py` tetap mempertahankan `fx_closing_rate`, `fx_*_rate_used`, 4 kolom `*_idr` terhitung segar, `fx_status = "ok"`, dan `fx_avg_is_estimate = true`.
  - [x] **Zero rumus highlight ganda**: `parse_idx_xbrl.py` (termasuk `operating_income` & `ebitda` di `write_batch_to_db`), `seed_mock_aadi_q2.py`, dan `seed_aadi_2025.py` semuanya memanggil `compute_report_highlights`.
  - [x] **Zero kode akun hantu**: grep repo memastikan `bs.equity_parent` dan `bs.cash\b` sudah tidak ada di kode aktif.
  - [x] `0` label Inggris di `labelId` dan `0` label duplikat dalam satu statement (termasuk 3 tag `"Lain-lain"` di `BMRI`: `OtherInterestIncome`, `OthersInterestExpenseInterestExpense`, `OtherShariaExpense`).
  - [x] `0 / 1.050` selisih paritas DB `financial_highlights` vs FE `computeMetrics.ts` (termasuk `BBTN` ROE memakai `TotalEquityParent`).
  - [x] `0` regresi identitas Neraca (`50/50`), Arus Kas (`50/50`), dan Laba Rugi (`50/50`).
- [x] Frontend & API:
  - [x] Perbarui dump lokal `scratch/lq45_q1_dump.json` (jika masih dipakai skrip tes) sebelum menjalankan `verify_metrics_bugs.mjs`.
  - [x] `biome check src/modules/financials scripts/test-financials.mjs` → **0 error, 0 warning**.
  - [x] `tsc --noEmit` → **0 error**.
  - [x] `verify_metrics_bugs.mjs` → **17 passed, 0 failed**.
  - [x] FastAPI `TestClient` checks (`/financials/issuers`, `/financials/highlights`, `/financials/AADI`, `/financials/BBTN`, `/financials/BMRI`, `/financials/TLKM`) → `200`.
