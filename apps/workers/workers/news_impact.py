"""Impact worker: retrieval kandidat dari company_profiles lalu AI final impact analysis.

Pipeline: news_articles.content --(analyzer)--> --(impact)--> article_impact_analysis.
Jalankan indexer dulu: uv run python -m workers.vault_indexer
"""

import argparse
import concurrent.futures
from datetime import date
import json
import threading
import time

from app.core.config import get_ai_config, get_embedding_config
from app.core.db import get_connection
from app.repositories.embedding_repository import fetch_chunks
from app.repositories.impact_repository import (
    fetch_company_profiles,
    fetch_pending_articles,
    save_impact_analysis,
)
from app.services.impact_analysis import (
    ANALYSIS_VERSION,
    analyze_impact,
    expand_peers,
    merge_candidates,
    retrieve_candidates,
    retrieve_vector_candidates,
    validate_impacts,
)
from app.services.profile_embeddings import embed_query


def _process_article(
    row: dict,
    query_vector: list[float] | None,
    profiles: list[dict],
    chunks: list[dict],
    config,
) -> tuple[str, str]:
    keyword_candidates = retrieve_candidates(row["title"], row["content"], profiles)
    vector_scores: dict[str, tuple[float, str]] = {}
    if chunks and query_vector is not None:
        vector_scores = retrieve_vector_candidates(
            row["title"], row["content"], chunks, query_vector
        )
    candidates = expand_peers(merge_candidates(keyword_candidates, vector_scores), profiles)
    candidate_rows = [p for p in profiles if p["ticker"] in {c.ticker for c in candidates}]
    audit_base = {
        "analysis_version": ANALYSIS_VERSION,
        "candidates": [
            {"ticker": c.ticker, "score": c.score, "matched_terms": list(c.matched_terms)}
            for c in candidates
        ],
    }

    if not candidates:
        with get_connection() as conn:
            save_impact_analysis(
                conn, row["id"], [], "not_relevant", 0,
                "Tidak ada kandidat lolos threshold retrieval.", config.model, audit_base,
            )
            conn.commit()
        return "not_relevant", ""

    parsed = analyze_impact(config, row["title"], row["content"], candidate_rows)
    selected, dropped = validate_impacts(parsed["impacts"], [c.ticker for c in candidates])
    peer_tickers = {c.ticker for c in candidates if any(t.startswith("peer:") for t in c.matched_terms)}
    ticker_rows = [
        {
            "ticker": item["ticker"],
            "impact_type": item["impact_type"],
            "confidence": item["confidence"],
            "reasoning": item["reasoning"],
            "source": "peer" if item["ticker"] in peer_tickers else "ai",
        }
        for item in selected
    ]
    relevance = "relevant" if parsed["relevant"] and selected else "not_relevant"
    confidence = max((item["confidence"] for item in selected), default=0.0)
    reasoning = "; ".join(f"{i['ticker']}: {i['reasoning']}" for i in selected) or "AI menyatakan tidak relevan."
    with get_connection() as conn:
        save_impact_analysis(
            conn, row["id"],
            [item["ticker"] for item in selected], relevance, confidence,
            reasoning, config.model, {**audit_base, "impacts": selected, "dropped_tickers": dropped},
            ticker_rows=ticker_rows,
        )
        conn.commit()
    return "analyzed", f"ok {row['id']}: {relevance} {', '.join(i['ticker'] for i in selected)}"


def run_once(limit: int, workers: int = 4, date_from: date | None = None, date_to: date | None = None) -> dict:
    config = get_ai_config()
    embedding_config = get_embedding_config()

    with get_connection() as conn:
        profiles = fetch_company_profiles(conn)
        if not profiles:
            return {"error": "company_profiles kosong; jalankan workers/vault_indexer dulu"}

        try:
            chunks = fetch_chunks(conn, embedding_config.model)
        except Exception:
            chunks = []
        articles = fetch_pending_articles(conn, limit, date_from=date_from, date_to=date_to)

    # Pre-encode query vectors on main thread to avoid multi-thread PyTorch/model contention.
    query_vectors: dict[int, list[float] | None] = {}
    if chunks and articles:
        for row in articles:
            query_vectors[row["id"]] = embed_query(
                embedding_config, f"{row['title']}\n{row['content'][:2000]}"
            )

    result = {
        "articles_checked": len(articles),
        "analyzed": 0,
        "not_relevant": 0,
        "chunks_loaded": len(chunks),
        "errors": [],
    }
    lock = threading.Lock()

    def worker(row: dict) -> None:
        try:
            status, msg = _process_article(
                row, query_vectors.get(row["id"]), profiles, chunks, config
            )
            with lock:
                result[status] += 1
                if msg:
                    print(msg, flush=True)
        except Exception as exc:
            with lock:
                result["errors"].append({"article_id": row["id"], "error": str(exc)[:300]})

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, workers)) as executor:
        list(executor.map(worker, articles))

    return result

def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze article impact against company profiles.")
    parser.add_argument("--once", action="store_true", help="Run one analysis cycle and exit.")
    parser.add_argument("--limit", type=int, default=20, help="Max articles per cycle.")
    parser.add_argument("--workers", type=int, default=4, help="Parallel worker threads.")
    parser.add_argument("--date-from", type=date.fromisoformat, help="First publish date to process (inclusive, WIB).")
    parser.add_argument("--date-to", type=date.fromisoformat, help="Last publish date to process (inclusive, WIB).")
    parser.add_argument("--interval", type=int, default=600, help="Seconds between cycles.")
    args = parser.parse_args()

    while True:
        print(json.dumps(run_once(
            args.limit, workers=args.workers, date_from=args.date_from, date_to=args.date_to
        ), ensure_ascii=False), flush=True)
        if args.once:
            break
        time.sleep(args.interval)

if __name__ == "__main__":
    main()
