# IDX Stock

Monorepo aplikasi saham IDX dengan frontend Next.js, API FastAPI, dan workers Python. Masing-masing aplikasi dijalankan secara terpisah dari foldernya sendiri.

## Menjalankan secara lokal

### Frontend

```bash
cd apps/web
pnpm install
```

Buat `apps/web/.env` dan atur URL API:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8001
```

Jalankan server frontend:

```bash
pnpm dev
```

Buka `http://localhost:3000`.

### API

Buka terminal baru:

```bash
cd apps/api
uv sync
```

Buat `apps/api/.env` dan isi koneksi PostgreSQL:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DB_NAME
```

Jalankan migrasi, kemudian nyalakan API:

```bash
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

Dokumentasi API tersedia di `http://localhost:8001/swagger`.

### Workers

Buka terminal baru:

```bash
cd apps/workers
cp .env.example .env
uv sync --dev
```

Isi `DATABASE_URL` di `apps/workers/.env`. Jalankan worker yang diperlukan secara terpisah. Contoh untuk mengambil berita sekali:

```bash
uv run python -m workers.news_collector --once
```

Contoh menjalankan worker berita secara berulang:

```bash
uv run python -m workers.news_collector --interval 600
```

Daftar worker dan perintahnya tersedia di [panduan workers](apps/workers/README.md). Panduan masing-masing aplikasi tersedia di [frontend](apps/web/README.md) dan [API](apps/api/README.md).
