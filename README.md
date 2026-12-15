# IDX Stock Project

Monorepo ini berisi frontend, API, dan workers untuk data saham IDX. Workers memperbarui berita dan hasil analisis dampak emiten di PostgreSQL (Neon).

| Lokasi | Fungsi |
| :--- | :--- |
| [`apps/web`](apps/web/README.md) | Frontend Next.js. Instal dependensi dan build dari folder ini dengan `pnpm`. |
| [`apps/api`](apps/api/README.md) | API FastAPI dan migrasi Alembic. Instal dependensi dari folder ini dengan `uv sync`. |
| [`apps/workers`](apps/workers/README.md) | Worker vault, embeddings, pengumpulan berita, ringkasan, dan analisis dampak. Instal dependensi dari folder ini dengan `uv sync`. |
| [`scripts/morning_sync.sh`](scripts/morning_sync.sh) | Menjalankan pipeline data harian dari satu perintah. |

---

## Cara Pakai Tiap Pagi

Siapkan `apps/workers/.env` sesuai panduan workers, jalankan `uv sync` dari `apps/workers`, dan pastikan migrasi API sudah diterapkan pada database. Dari root repo, jalankan:

```bash
./scripts/morning_sync.sh
```

Script ini memperbarui data langsung di PostgreSQL dan memakai Codex CLI untuk ringkasan serta analisis dampak.

### Alur yang Dijalankan

1. **Company Vault & Embeddings** (`vault_indexer` + `profile_embeddings`) — skip otomatis jika profil tidak berubah.
2. **News Collector** (`workers.news_collector --once`) — mengambil URL berita terbaru dari sitemap sumber aktif.
3. **News Analyzer** (`workers.news_analyzer --once --limit 50` loop) — fetch konten artikel bersih + fallback ringkasan dari meta description (tanpa AI).
4. **News Summarizer (Codex CLI)** (`workers.news_summarizer`) — melengkapi ringkasan AI untuk artikel yang belum punya ringkasan menggunakan `gpt-6-luna`.
5. **News Impact (Codex CLI)** (`workers.news_impact`) — memproses antrean berita memakai `gpt-6-luna`.
6. **Ringkasan Akhir** — menampilkan statistik artikel `N` hari terakhir di database.

---

## Opsi Sinkronisasi

```bash
./scripts/morning_sync.sh --help
```

| Flag                | Default                                      | Kegunaan                                                                                   |
| :------------------ | :------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `--days N`          | `7`                                          | Tampilkan statistik artikel dari `N` hari terakhir. |
| `--batch-size N`    | `30`                                         | Jumlah artikel per batch worker.                                                           |
| `--workers N`       | `4`                                          | Jumlah worker paralel per batch ringkasan dan analisis dampak. |
| `--max-batches N`   | `10`                                         | Batas maksimum batch analisis dampak per sekali jalan. |
| `--pull`            | off                                          | Jalankan satu `git pull --ff-only` dari root ketika working tree bersih. |
| `--skip-vault`      | off                                          | Lewati langkah `vault_indexer` & `profile_embeddings`.                                     |
| `--skip-summarizer` | off                                          | Lewati langkah `news_summarizer`. |

Langkah AI menjalankan `codex exec` dengan model `gpt-6-luna`; pastikan Codex CLI sudah terpasang dan login (`codex login`).

### Contoh Kombinasi

```bash
# Sync pagi standar + pull repo terbaru
./scripts/morning_sync.sh --pull

# Jalankan lebih banyak batch dan tampilkan statistik 14 hari terakhir
./scripts/morning_sync.sh --days 14 --max-batches 50
```

---

## Perintah Bantuan

- Codex CLI harus sudah terpasang dan login (`codex login`).
- Cek proses worker/server yang masih berjalan:
  ```bash
  ps aux | grep -E "workers\.|uvicorn" | grep -v grep
  ```
- Hentikan paksa jika ada proses yang tertinggal:
  ```bash
  pkill -f "workers\.|uvicorn"
  ```
