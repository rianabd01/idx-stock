# Rencana Desain Database Laporan Keuangan BEI (IDX)

Dokumen ini merancang skema PostgreSQL untuk menerima, menormalisasi, dan menyajikan data **laporan keuangan emiten BEI (IDX)** menggunakan pendekatan **Hybrid Model**:
- **Header (`financial_reports`)**: metadata filing, versi/restatement, standar akuntansi, format penyajian, mata uang, satuan, dan kurs konversi.
- **Detail *long-form* (`financial_statement_items`)**: seluruh baris angka asli laporan lintas sektor tanpa perlu migrasi kolom baru setiap ada akun/PSAK baru.
- **Kamus akun (`financial_accounts` & `financial_account_aliases`)**: pemetaan tag XBRL / label sumber ke kode akun kanonik.
- **Ringkasan (*read-optimized*, `financial_highlights`)**: metrik inti & rasio fundamental non-harga untuk query cepat, chart tren, screener, dan konteks AI/RAG.
- **Kurs referensi (`fx_rates`)**: deret waktu harian kurs acuan Bank Indonesia (**JISDOR** / Kurs Transaksi BI) sesuai prinsip **PSAK 221 (ex-PSAK 10)**.

Skema ini mengikuti konvensi database monorepo `idx-stock` (`apps/api` sebagai pemilik migrasi Alembic, raw SQL `psycopg`, `bigserial`, `text`, `numeric`, `jsonb`, `timestamptz`, `CHECK`, `*_hash` untuk idempotency, dan flag `is_latest` selaras pola `network_versions.is_active`).

---

## 1. ERD (Entity Relationship Diagram)

```mermaid
erDiagram
    company_profiles {
        bigserial id PK
        text ticker UK "existing master emiten"
        text company_name
        text sector
        text subsector
    }

    fx_rates {
        date rate_date PK
        text base_currency PK "ISO 4217, mis. USD"
        text quote_currency PK "default IDR"
        text rate_source PK "bi_jisdor, bi_tx_mid, bi_tx_buy, bi_tx_sell"
        numeric rate "kurs terhadap quote_currency"
        jsonb raw_meta
        timestamptz fetched_at
    }

    financial_reports {
        bigserial id PK
        text ticker FK "ref company_profiles.ticker"
        integer fiscal_year "UK grup periode"
        text fiscal_period "Q1, Q2, Q3, Q4, FY"
        date period_start "NULL jika instant murni"
        date period_end
        integer period_months "3, 6, 9, 12"
        text audit_status "unaudited, limited_review, audited"
        text entity_scope "consolidated, parent_only"
        text taxonomy_type "general, property, infrastructure, financesharia, securities, insurance, cic, financing"
        boolean is_sharia "true untuk bank/entitas syariah"
        text accounting_standard "PSAK, PSAK_117, PSAK_SYARIAH"
        text bs_format "classified, liquidity, kik"
        text is_format "function, nature, insurance_117, banking, kik"
        text cf_format "direct, indirect"
        integer revision_no "versi revisi dokumen"
        boolean is_restated "true jika penyajian kembali"
        boolean is_latest "unique partial index per periode dan scope"
        text currency "ISO 4217 mata uang penyajian"
        text functional_currency "ISO 4217 mata uang fungsional"
        bigint unit_scale "1, 1000, 1000000, 1000000000"
        numeric fx_closing_rate "kurs penutup period_end ke IDR"
        numeric fx_average_rate "kurs rata-rata period_start..period_end ke IDR"
        text fx_rate_source "bi_jisdor, filing_disclosed"
        text source_type "idx_xbrl, idx_pdf, stockanalysis, manual"
        text source_url
        text file_hash "SHA-256 idempotency"
        timestamptz filed_at
        jsonb raw_meta
        timestamptz created_at
        timestamptz updated_at
    }

    financial_accounts {
        text code PK "mis. bs.total_assets, is.revenue, bk.nii"
        text statement_type "balance_sheet, income_statement, cash_flow, equity_change, note"
        text taxonomy_type "general atau spesifik entry point"
        text accounting_standard "berlaku untuk rezim PSAK tertentu"
        text label_id
        text label_en
        text value_type "currency, shares, per_share, percent, ratio, count"
        boolean is_instant "true Neraca, false Laba Rugi dan Arus Kas"
        text parent_code FK "self-ref hierarki akun"
        smallint normal_sign "1 atau -1"
        integer sort_order
    }

    financial_account_aliases {
        bigserial id PK
        text source_type "idx_xbrl, stockanalysis, manual"
        text source_key "nama tag XBRL atau key scraper"
        text account_code FK "ref financial_accounts.code"
        text taxonomy_type "opsional pembeda tag antar sektor"
        text accounting_standard "opsional pembeda PSAK lama vs PSAK 117"
    }

    financial_statement_items {
        bigserial id PK
        bigint report_id FK "ref financial_reports.id"
        text statement_type "balance_sheet, income_statement, cash_flow, equity_change, note"
        text section_code "asset, liability, temp_syirkah, equity, net_assets, op, inv, fin"
        text account_code FK "nullable jika belum ter-mapping"
        text raw_key "tag XBRL atau key sumber"
        text raw_label "label asli dokumen"
        numeric raw_amount "angka mentah sesuai unit_scale"
        numeric amount "ternormalisasi raw_amount * unit_scale dalam currency asli"
        text period_basis "instant, ytd, quarter"
        bigint parent_item_id FK "self-ref subtotal/induk baris"
        integer sort_order
        boolean is_total
        jsonb extra
    }

    financial_highlights {
        bigint report_id PK "PK sekaligus FK financial_reports.id"
        text ticker
        integer fiscal_year
        text fiscal_period
        integer period_months
        date period_end
        text taxonomy_type
        text currency "mata uang asli source of truth"
        numeric revenue
        numeric gross_profit
        numeric operating_income
        numeric net_income_total
        numeric net_income_parent
        numeric ebitda
        numeric total_assets
        numeric total_liabilities
        numeric total_equity_parent
        numeric cash_and_equivalents
        numeric total_debt
        numeric operating_cash_flow
        numeric capex
        numeric free_cash_flow
        bigint shares_outstanding
        numeric eps_basic
        numeric net_interest_income "khusus perbankan"
        numeric total_loans "khusus perbankan atau pembiayaan"
        numeric total_deposits "DPK atau dana syirkah temporer"
        numeric npl_gross_pct "NPL atau NPF"
        numeric nim_pct
        numeric casa_pct
        numeric car_pct
        numeric insurance_service_rev "khusus asuransi PSAK 117"
        numeric insurance_service_exp "khusus asuransi PSAK 117"
        numeric net_asset_value "khusus KIK atau DIRE"
        numeric units_outstanding "khusus KIK atau DIRE"
        numeric nav_per_unit "khusus KIK atau DIRE"
        numeric revenue_idr "snapshot konversi pakai fx_average_rate"
        numeric net_income_parent_idr "snapshot konversi pakai fx_average_rate"
        numeric total_assets_idr "snapshot konversi pakai fx_closing_rate"
        numeric total_equity_parent_idr "snapshot konversi pakai fx_closing_rate"
        numeric fx_closing_rate_used
        numeric fx_average_rate_used
        numeric roe_pct "unitless"
        numeric roa_pct "unitless"
        numeric npm_pct "unitless"
        numeric der "unitless"
        numeric current_ratio "unitless"
        jsonb extra_metrics "metrik spesifik sektor seperti MKBD, LAR, RBC"
        timestamptz computed_at
    }

    financial_ingest_logs {
        bigserial id PK
        bigint report_id FK "nullable jika gagal sebelum insert header"
        text ticker
        text source_type "idx_xbrl, idx_pdf, stockanalysis, manual"
        text source_url
        text status "fetched, parsed, mapped, failed, skipped"
        integer unmapped_items_count
        integer duration_ms
        text error_message
        jsonb meta
        timestamptz ingested_at
    }

    company_profiles ||--o{ financial_reports : "memiliki laporan"
    financial_reports ||--o{ financial_statement_items : "berisi baris akun"
    financial_reports ||--|| financial_highlights : "diringkas menjadi"
    financial_reports ||--o{ financial_ingest_logs : "memiliki log proses"
    financial_accounts ||--o{ financial_account_aliases : "dipetakan dari tag"
    financial_accounts ||--o{ financial_statement_items : "mengklasifikasi"
    financial_accounts ||--o{ financial_accounts : "parent_code"
    financial_statement_items ||--o{ financial_statement_items : "parent_item_id"
    fx_rates }o..o{ financial_reports : "acuan closing dan average rate"
```

---

## 2. Alur Konversi Mata Uang & Rasio (PSAK 221 / ex-PSAK 10)

```mermaid
flowchart LR
    RAW["Nilai Mentah Dokumen<br/>(raw_amount + unit_scale)"] --> NORM["Nilai Native Ternormalisasi<br/>(amount = raw_amount x unit_scale)<br/>Disimpan apa adanya di currency asli"]
    NORM --> BS["Pos Neraca<br/>(period_basis = instant)"]
    NORM --> ISCF["Pos Laba Rugi dan Arus Kas<br/>(period_basis = ytd / quarter)"]
    FX["fx_rates<br/>(JISDOR / Kurs Transaksi BI)"] --> CR["closing_rate<br/>(tanggal period_end)"]
    FX --> AR["average_rate<br/>(rata-rata period_start..period_end)"]
    BS --> BS_IDR["*_idr (Snapshot Neraca)"]
    CR --> BS_IDR
    ISCF --> ISCF_IDR["*_idr (Snapshot Laba Rugi/CF)"]
    AR --> ISCF_IDR
    NORM --> RATIO["Rasio Fundamental<br/>(ROE, ROA, NPM, DER, NPL, CAR)<br/>Unitless, tidak perlu konversi FX"]
    BS_IDR --> VAL["Rasio Valuasi<br/>(PBV = harga IDR / BVPS IDR)<br/>Dihitung di layer query / market"]
    ISCF_IDR --> VAL2["Rasio Valuasi<br/>(PER = harga IDR / EPS IDR)<br/>Dihitung di layer query / market"]
```

### Aturan Wajib FX
1. **Jangan menimpa angka asli (`USD`) dengan hasil konversi (`IDR`).** Kolom `amount` dan metrik utama di `financial_highlights` selalu disimpan dalam mata uang asli dokumen.
2. **Gunakan `JISDOR` / Kurs Transaksi BI** (sejak 5 April 2021 Bank Indonesia tidak lagi menerbitkan istilah resmi "Kurs Tengah BI").
3. **Pisahkan `closing_rate` dan `average_rate`** karena pergerakan USD/IDR antar-periode bisa signifikan (contoh: ~Rp16.668–16.670 pada 31 Des 2025 vs ~Rp17.877–17.998 pada 30 Sep 2026).
4. **Simpan `fx_closing_rate_used` & `fx_average_rate_used`** di `financial_highlights` agar setiap angka `*_idr` selalu bisa diaudit ulang (*reproducible*).
5. **Rasio berbasis harga saham (`PER`, `PBV`, `EV/EBITDA`, `DY`) tidak disimpan di sini** karena harga berubah setiap hari; hitung di layer API/market setelah menyamakan mata uang ke IDR.

---

## 3. Ringkasan 8 *Entry Point* Taksonomi XBRL BEI

| `taxonomy_type` | Contoh Sampel | Mata Uang & `unit_scale` | Pola Khas untuk Skema |
| :--- | :--- | :--- | :--- |
| `general` | ICBP, INCO | IDR (`1_000_000`) / USD (`1_000`–`1_000_000`) | Format klasik COGS → Gross Profit → Operating Income → Net Income. |
| `property` | BSDE, CTRA | IDR (`1` penuh vs `1_000_000`) | *Development* vs *recurring revenue*, persediaan lahan/*land bank*. |
| `infrastructure` | TLKM, PGAS | IDR (`1_000_000_000`) / USD (`1_000`–`1`) | Banyak memakai `is_format = nature` (TLKM) dan mata uang USD (PGAS). |
| `financesharia` | BBCA, BRIS | IDR (`1_000_000`) | `bs_format = liquidity`; bank syariah (`is_sharia = true`) punya **Dana Syirkah Temporer** (`section_code = temp_syirkah`) & **NPF**. |
| `securities` | TRIM, PANS | IDR (`1_000` vs `1` penuh) | Komisi perantara, penjaminan emisi, portofolio efek, dan **MKBD** (`extra_metrics`). |
| `insurance` | TUGU, MREI | IDR (`1_000_000`) | Transisi **PSAK 117 (IFRS 17)** mulai 2025: `insurance_service_rev` / `insurance_service_exp` + risiko restatement/keterlambatan. |
| `cic` (KIK/DIRE/ETF) | XCID, XCIS, R-LQ45X | IDR (`1` penuh) | Bukan ekuitas/saham, melainkan **Aset Bersih (NAB)** & **Unit Penyertaan**. |
| `financing` | BFIN, ADMF | IDR (`1_000_000`) | Piutang pembiayaan konsumen/*murabahah*, CKPN, dan *cost of fund*. |

---

## 4. Constraint, Index, dan Catatan Desain

- **Uniqueness & Versioning (`financial_reports`)**:
  - `UNIQUE (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)`
  - Partial unique index untuk menjaga tepat 1 laporan aktif terbaru:
    `CREATE UNIQUE INDEX idx_fin_reports_latest ON financial_reports (ticker, fiscal_year, fiscal_period, period_months, entity_scope) WHERE is_latest = true;`
- **Uniqueness Item (`financial_statement_items`)**:
  - `UNIQUE (report_id, statement_type, raw_key, period_basis)`
  - Index `(report_id, statement_type)` dan `(account_code)`.
- **Performa Query (`financial_highlights`)**:
  - Index `(ticker, fiscal_year DESC, period_months DESC)` untuk grafik tren & halaman emiten.
  - Index `(taxonomy_type, fiscal_year, fiscal_period)` untuk screener lintas emiten per sektor.
- **YTD vs Standalone Quarter**:
  - Laporan Laba Rugi & Arus Kas BEI umumnya kumulatif YTD (`3M`, `6M`, `9M`, `12M`). Jangan menimpa angka `9M` dengan angka `Q3 standalone` (`9M - 6M`); bedakan lewat `period_basis` (`instant` / `ytd` / `quarter`).
- **Laba & Ekuitas Entitas Induk vs NCI**:
  - Pisahkan `net_income_total` dan `net_income_parent`. Perhitungan `EPS` & `ROE` selalu memakai porsi pemilik entitas induk (`*_parent`).
- **Tradeoff Foreign Key `company_profiles.ticker`**:
  - Jika worker keuangan berpotensi menerima emiten IPO baru sebelum `vault_indexer` dijalankan, pastikan worker membuat stub baris di `company_profiles` lebih dulu — atau ubah `ticker` menjadi kolom `text` terindeks tanpa strict FK (mengikuti pola `article_impact_tickers`).
- **Perluasan Tahap Lanjut (Opsional)**:
  - Bisa ditambahkan `financial_segments` (rincian pendapatan/laba per segmen bisnis & geografi) atau `market_valuations` (harga harian + `PER`/`PBV`/`EV/EBITDA`) tanpa mengubah tabel-tabel inti di atas.

---

## 5. Checklist Implementasi

1. Buat migrasi Alembic baru di `apps/api/migrations/versions/` untuk `fx_rates`, `financial_reports`, `financial_accounts`, `financial_account_aliases`, `financial_statement_items`, `financial_highlights`, dan `financial_ingest_logs`.
2. Siapkan seed awal `financial_accounts` & `financial_account_aliases` (prioritas: `general`, `property`, `infrastructure`, `financesharia`, `financing`, `insurance` PSAK 117, `securities`, `cic`).
3. Buat worker FX di `apps/workers` untuk tarik kurs harian `bi_jisdor` / `bi_tx_*` ke `fx_rates`.
4. Buat worker ingest laporan keuangan (parse → simpan `financial_reports` + `financial_statement_items` → hitung `financial_highlights` & log ke `financial_ingest_logs`).
5. Tambah router read API di `apps/api/app/routers/` untuk menampilkan laporan keuangan & tren metrik di `apps/web`.
