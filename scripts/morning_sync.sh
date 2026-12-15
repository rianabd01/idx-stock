#!/usr/bin/env zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WORKERS_DIR="$ROOT_DIR/apps/workers"
WORKERS_PY="$WORKERS_DIR/.venv/bin/python"
CODEX_MODEL="gpt-6-luna"

DAYS=7
BATCH_SIZE=30
WORKERS=4
MAX_ANALYZER_ROUNDS=10
MAX_SUMMARY_BATCHES=10
MAX_IMPACT_BATCHES=10

DO_PULL=0
SKIP_VAULT=0
SKIP_SUMMARIZER=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --days) DAYS="$2"; shift 2 ;;
    --batch-size) BATCH_SIZE="$2"; shift 2 ;;
    --workers) WORKERS="$2"; shift 2 ;;
    --max-batches) MAX_IMPACT_BATCHES="$2"; shift 2 ;;
    --pull) DO_PULL=1; shift ;;
    --skip-vault) SKIP_VAULT=1; shift ;;
    --skip-summarizer) SKIP_SUMMARIZER=1; shift ;;
    -h|--help)
      cat << 'USAGE'
Usage: ./scripts/morning_sync.sh [options]

Options:
  --days N             Rentang hari untuk ringkasan database di akhir (default: 7)
  --batch-size N       Jumlah artikel per batch worker (--limit) (default: 30)
  --workers N          Jumlah worker paralel per batch (default: 4)
  --max-batches N      Maksimum batch news_impact per sekali jalan (default: 10)
  --pull               Jalankan git pull --ff-only jika monorepo bersih
  --skip-vault         Lewati vault_indexer & profile_embeddings
  --skip-summarizer    Lewati worker news_summarizer
USAGE
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

echo "============================================================"
echo " IDX Stock Morning Data Sync - $(date '+%Y-%m-%d %H:%M:%S %Z')"
echo "============================================================"

if [[ "$DO_PULL" -eq 1 ]]; then
  echo "\n[0/5] Git pull monorepo..."
  if [[ -z "$(git -C "$ROOT_DIR" status --porcelain)" ]]; then
    git -C "$ROOT_DIR" pull --ff-only
  else
    echo "  -> Git pull dilewati (ada perubahan lokal)"
  fi
fi

if [[ "$SKIP_VAULT" -eq 0 ]]; then
  echo "\n[1/5] Sync Company Vault & Profile Embeddings..."
  (cd "$WORKERS_DIR" && PYTHONUNBUFFERED=1 "$WORKERS_PY" -m workers.vault_indexer --once)
  (cd "$WORKERS_DIR" && PYTHONUNBUFFERED=1 HF_HUB_DISABLE_XET=1 "$WORKERS_PY" -m workers.profile_embeddings --once)
else
  echo "\n[1/5] Lewati Vault & Profile Embeddings (--skip-vault)"
fi

echo "\n[2/5] Collect berita terbaru dari sitemap (news_collector)..."
(cd "$WORKERS_DIR" && PYTHONUNBUFFERED=1 "$WORKERS_PY" -m workers.news_collector --once)

echo "\n[3/5] Fetch konten artikel baru (news_analyzer)..."
analyzer_round=0
while [[ "$analyzer_round" -lt "$MAX_ANALYZER_ROUNDS" ]]; do
  analyzer_round=$((analyzer_round + 1))
  out=$(cd "$WORKERS_DIR" && PYTHONUNBUFFERED=1 "$WORKERS_PY" -m workers.news_analyzer --once --limit 50)
  print -r -- "$out"
  fetched=$(print -r -- "$out" | tail -n 1 | "$WORKERS_PY" -c "import json,sys; print(json.load(sys.stdin).get('contents_fetched', 0))" 2>/dev/null || echo 0)
  if [[ "$fetched" -eq 0 ]]; then
    break
  fi
done

if [[ "$SKIP_SUMMARIZER" -eq 0 ]]; then
  echo "\n[4/5] AI Summarizer via Codex CLI (${CODEX_MODEL}, batch=${BATCH_SIZE}, workers=${WORKERS})..."
  sum_batch=0
  while [[ "$sum_batch" -lt "$MAX_SUMMARY_BATCHES" ]]; do
    sum_batch=$((sum_batch + 1))
    out=$(cd "$WORKERS_DIR" && AI_PROVIDER=codex AI_MODEL="$CODEX_MODEL" PYTHONUNBUFFERED=1 "$WORKERS_PY" -m workers.news_summarizer \
      --once --limit "$BATCH_SIZE" --workers "$WORKERS")
    print -r -- "$out"
    progress=$(print -r -- "$out" | tail -n 1 | "$WORKERS_PY" -c "import json,sys; d=json.load(sys.stdin); print(0 if d.get('articles_checked', 0) == 0 or d.get('summarized', 0) == 0 else 1)" 2>/dev/null || echo 0)
    if [[ "$progress" -eq 0 ]]; then
      break
    fi
  done
else
  echo "\n[4/5] Lewati AI Summarizer (--skip-summarizer)"
fi

echo "\n[5/5] Impact analysis via Codex CLI (${CODEX_MODEL}, batch=${BATCH_SIZE}, workers=${WORKERS})..."
batch=0
while [[ "$batch" -lt "$MAX_IMPACT_BATCHES" ]]; do
  batch=$((batch + 1))
  echo "  -> Batch $batch/$MAX_IMPACT_BATCHES"
  out=$(cd "$WORKERS_DIR" && AI_PROVIDER=codex AI_MODEL="$CODEX_MODEL" PYTHONUNBUFFERED=1 HF_HUB_DISABLE_XET=1 "$WORKERS_PY" -m workers.news_impact \
    --once --limit "$BATCH_SIZE" --workers "$WORKERS")
  print -r -- "$out"
  progress=$(print -r -- "$out" | tail -n 1 | "$WORKERS_PY" -c "import json,sys; d=json.load(sys.stdin); print(0 if d.get('articles_checked', 0) == 0 or (d.get('analyzed', 0) + d.get('not_relevant', 0)) == 0 else 1)" 2>/dev/null || echo 0)
  if [[ "$progress" -eq 0 ]]; then
    echo "  -> Antrean news_impact selesai/berhenti."
    break
  fi
done

echo "\n=== Ringkasan Database (${DAYS} hari terakhir) ==="
(cd "$WORKERS_DIR" && "$WORKERS_PY" - "$DAYS" << 'PYEOF'
import sys
from app.core.db import get_connection

days = int(sys.argv[1])
with get_connection() as conn:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                count(*) AS total_recent,
                count(*) FILTER (WHERE content IS NOT NULL AND length(content) > 0) AS with_content,
                count(*) FILTER (WHERE length(content) > 50 AND (summary IS NULL OR length(summary) < 10)) AS missing_summary,
                count(*) FILTER (WHERE EXISTS (SELECT 1 FROM article_impact_analysis i WHERE i.article_id = a.id)) AS analyzed,
                count(*) FILTER (WHERE EXISTS (SELECT 1 FROM article_impact_analysis i WHERE i.article_id = a.id AND i.relevance = 'relevant')) AS relevant,
                count(*) FILTER (WHERE EXISTS (SELECT 1 FROM article_impact_analysis i WHERE i.article_id = a.id AND i.relevance = 'not_relevant')) AS not_relevant,
                count(*) FILTER (WHERE content IS NOT NULL AND length(content) > 0 AND NOT EXISTS (SELECT 1 FROM article_impact_analysis i WHERE i.article_id = a.id)) AS pending_impact
            FROM news_articles a
            WHERE coalesce(published_at, scraped_at) >= now() - make_interval(days => %s)
            """,
            (days,),
        )
        print(cur.fetchone())
PYEOF
)

echo "\nSelesai! $(date '+%Y-%m-%d %H:%M:%S %Z')"
