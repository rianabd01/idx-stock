# IDX Stock Network Analysis

Frontend aplikasi **IDX Stock Network Analysis**. Aplikasi ini memvisualisasikan jaringan kepemilikan saham dari data publikasi IDX: investor, emiten, dan hubungan ownership antar node.

Backend FastAPI berada di folder [idx-stcok-backend](./idx-stcok-backend) dan menyediakan data graph dari PostgreSQL.

## Fitur utama

- Visualisasi network ownership investor -> emiten.
- Search node investor/emiten dari backend.
- Load subgraph per node ketika user memilih node, bukan memuat seluruh graph setiap interaksi.
- Relationship depth control untuk melihat koneksi 1-3 hop.
- Source tracking dari URL campaign seperti `?source=instagram`.
- Backend API HTTPS via `NEXT_PUBLIC_API_BASE_URL`.

## Tech stack

- Next.js App Router
- React
- TypeScript
- Tailwind CSS
- Cytoscape.js
- Biome
- pnpm

## Struktur penting

```text
src/modules/network-analysis/
  components/        UI network analysis
  hooks/             state/data hooks untuk graph, search, selected node
  services/          client API ke backend FastAPI
  types/             kontrak response graph

src/mock/api/network-analysis-graph.json
  fallback/dev export graph dari backend generator
```

File API client utama:

```text
src/modules/network-analysis/services/networkAnalysisApi.ts
```

## Environment

Buat `.env` di root frontend:

```env
NEXT_PUBLIC_API_BASE_URL=https://101-32-249-2.sslip.io
```

Untuk local backend:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8001
```

Nilai ini dipakai browser untuk request ke backend. Karena variabelnya `NEXT_PUBLIC_*`, value akan ikut masuk bundle client.

## Menjalankan frontend local

Install dependency:

```bash
pnpm install
```

Jalankan development server:

```bash
pnpm dev
```

Buka:

```text
http://localhost:3000
```

Pastikan backend juga hidup dan `NEXT_PUBLIC_API_BASE_URL` mengarah ke backend yang benar.

## Build production

```bash
pnpm build
```

Preview production build:

```bash
pnpm start
```

## Quality checks

```bash
pnpm exec tsc --noEmit
pnpm exec biome check .
```

Catatan: jika `graphify-out/` ikut ter-scan dan menyebabkan lint noise, jalankan check terarah ke file yang diubah atau exclude folder tersebut dari konfigurasi Biome.

## Integrasi backend

Frontend memakai endpoint berikut:

```text
GET  /network-analysis
GET  /network-analysis/search?q=pollux
GET  /network-analysis/nodes/company:SRTG?depth=1
POST /analytics/source
```

Implementasi client:

```text
src/modules/network-analysis/services/networkAnalysisApi.ts
```

Default behavior:

- initial page load memanggil `/network-analysis` untuk overview graph.
- search input memanggil `/network-analysis/search` dengan debounce.
- ketika node dipilih atau depth berubah, frontend memanggil `/network-analysis/nodes/{nodeId}?depth={depth}`.
- jika URL mengandung `?source=...`, frontend mengirim tracking ke `/analytics/source`.

## Source tracking

Contoh URL campaign:

```text
https://idx-stock.netlify.app/?source=instagram
```

Frontend akan:

1. membaca query param `source`.
2. membuat `visitor_id` dan menyimpannya di `localStorage`.
3. mengirim event ke backend.
4. menahan pengiriman ulang untuk source yang sama selama 10 menit.

Backend juga punya dedupe 10 menit, jadi reload/spam dari visitor yang sama tidak menghasilkan write DB berlebihan.

## Deployment frontend

Untuk Netlify/Vercel, set environment variable:

```env
NEXT_PUBLIC_API_BASE_URL=https://101-32-249-2.sslip.io
NEXT_PUBLIC_SITE_URL=https://idx-stock.rianabd.art
```

`NEXT_PUBLIC_SITE_URL` menentukan domain canonical, sitemap, dan metadata berbagi. Setel ke domain publik utama. Setelah env berubah, redeploy frontend karena value `NEXT_PUBLIC_*` dibaca saat build.

## Troubleshooting

### CORS error

Pastikan origin deploy frontend masuk whitelist CORS backend. Saat ini backend mengizinkan:

```text
http://localhost:3000
http://127.0.0.1:3000
https://idx-stock.netlify.app
```

Jika domain frontend berubah, update CORS backend lalu redeploy backend.

### Mixed content error

Jika frontend deploy memakai HTTPS, backend juga harus HTTPS. Gunakan:

```env
NEXT_PUBLIC_API_BASE_URL=https://101-32-249-2.sslip.io
```

Jangan pakai `http://101.32.249.2` dari frontend HTTPS.

### Data tidak berubah setelah update backend

Backend punya in-memory cache 5 menit untuk endpoint graph/search/subgraph. Restart backend atau tunggu TTL jika perlu melihat perubahan segera.
