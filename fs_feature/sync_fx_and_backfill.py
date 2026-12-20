#!/usr/bin/env python3
"""Seed kurs referensi JISDOR & sinkronisasi kurs + konversi IDR generik untuk seluruh laporan non-IDR.

Aturan PSAK 221 & anti-fallback ketat:
  - Neraca (total_assets, total_equity_parent) -> fx_closing_rate (kurs JISDOR terakhir dalam jendela libur 10 hari period_end)
  - Laba Rugi (revenue, net_income_parent)     -> fx_average_rate:
      * AVG(rate) jika tersedia >= 3 titik di [period_start, period_end] (fx_avg_is_estimate = false)
      * Midpoint(opening, closing) dalam jendela libur 10 hari jika hanya titik batas tersedia (fx_avg_is_estimate = true)
      * Tetap NULL tanpa fallback jika periode/mata uang tidak punya kurs dalam jendela 10 hari.

Penggunaan:
    python fs_feature/sync_fx_and_backfill.py
"""

from __future__ import annotations

import os
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from psycopg.types.json import Jsonb

ENV_FILE = Path(__file__).resolve().parent.parent / "apps" / "api" / ".env"
TWO_DP = Decimal("0.01")
FOUR_DP = Decimal("0.0001")
HOLIDAY_WINDOW_DAYS = 10

SEED_RATES = [
    (
        "2025-12-31", "USD", "IDR", "bi_jisdor", Decimal("16669"),
        {"verified_from": "BI JISDOR boundary 2025-12-31"},
    ),
    (
        "2026-03-30", "USD", "IDR", "bi_jisdor", Decimal("16993"),
        {"verified_from": "search_web suara.com / scribd.com; selaras filing ADMR/BRPT/ESSA/MEDC"},
    ),
    (
        "2026-03-31", "USD", "IDR", "bi_jisdor", Decimal("16999"),
        {"verified_from": "search_web kontan.co.id / ajaib.co.id; selaras filing INCO/PGAS"},
    ),
]


def resolve_period_fx(
    cur,
    currency: str,
    period_start: date | None,
    period_end: date,
) -> tuple[Decimal | None, Decimal | None, bool | None]:
    """Return (fx_close, fx_avg, avg_is_estimate) within strict 10-day holiday windows."""
    cur.execute(
        """
        SELECT rate
        FROM fx_rates
        WHERE base_currency = %s
          AND quote_currency = 'IDR'
          AND rate_source = 'bi_jisdor'
          AND rate_date BETWEEN %s - INTERVAL '10 days' AND %s
        ORDER BY rate_date DESC
        LIMIT 1
        """,
        (currency, period_end, period_end),
    )
    row = cur.fetchone()
    fx_close: Decimal | None = row[0] if row else None

    fx_avg: Decimal | None = None
    avg_is_estimate: bool | None = None
    if period_start is not None:
        cur.execute(
            """
            SELECT COUNT(*), AVG(rate)
            FROM fx_rates
            WHERE base_currency = %s
              AND quote_currency = 'IDR'
              AND rate_source = 'bi_jisdor'
              AND rate_date BETWEEN %s AND %s
            """,
            (currency, period_start, period_end),
        )
        cnt, avg_rate = cur.fetchone()
        if cnt and cnt >= 3 and avg_rate is not None:
            fx_avg = Decimal(avg_rate).quantize(FOUR_DP, ROUND_HALF_UP)
            avg_is_estimate = False
        elif fx_close is not None:
            cur.execute(
                """
                SELECT rate
                FROM fx_rates
                WHERE base_currency = %s
                  AND quote_currency = 'IDR'
                  AND rate_source = 'bi_jisdor'
                  AND rate_date BETWEEN %s - INTERVAL '10 days' AND %s
                ORDER BY rate_date DESC
                LIMIT 1
                """,
                (currency, period_start, period_start),
            )
            open_row = cur.fetchone()
            if open_row and open_row[0] is not None:
                fx_avg = ((open_row[0] + fx_close) / Decimal("2")).quantize(FOUR_DP, ROUND_HALF_UP)
                if fx_avg == fx_avg.to_integral_value():
                    fx_avg = fx_avg.quantize(Decimal("1"))
                avg_is_estimate = True

    return fx_close, fx_avg, avg_is_estimate


def main() -> None:
    load_dotenv(ENV_FILE)
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError(f"DATABASE_URL tidak ditemukan di {ENV_FILE}")

    updated_count = 0
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            for rate_date, base, quote, src, rate, meta in SEED_RATES:
                cur.execute(
                    """
                    INSERT INTO fx_rates (rate_date, base_currency, quote_currency, rate_source, rate, raw_meta)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (rate_date, base_currency, quote_currency, rate_source)
                    DO UPDATE SET rate = EXCLUDED.rate, raw_meta = EXCLUDED.raw_meta, fetched_at = now()
                    """,
                    (rate_date, base, quote, src, rate, Jsonb(meta)),
                )

            cur.execute(
                """
                SELECT id, ticker, currency, period_start, period_end,
                       fx_closing_rate, fx_average_rate, fx_rate_source
                FROM financial_reports
                WHERE currency <> 'IDR'
                  AND (fx_closing_rate IS NULL OR fx_average_rate IS NULL)
                ORDER BY ticker, fiscal_year, period_months
                """
            )
            candidates = cur.fetchall()

            for rep_id, _ticker, currency, period_start, period_end, old_close, old_avg, old_src in candidates:
                res_close, res_avg, avg_is_est = resolve_period_fx(cur, currency, period_start, period_end)
                new_close = old_close if old_close is not None else res_close
                new_avg = old_avg if old_avg is not None else res_avg
                filled_close = old_close is None and new_close is not None
                filled_avg = old_avg is None and new_avg is not None
                if not (filled_close or filled_avg):
                    continue

                new_src = old_src or "bi_jisdor"
                cur.execute(
                    """
                    UPDATE financial_reports
                    SET fx_closing_rate = COALESCE(fx_closing_rate, %s),
                        fx_average_rate = COALESCE(fx_average_rate, %s),
                        fx_rate_source  = COALESCE(fx_rate_source, %s),
                        updated_at      = now()
                    WHERE id = %s
                    """,
                    (new_close, new_avg, new_src, rep_id),
                )

                fx_status = "ok" if (new_close is not None and new_avg is not None) else "missing_period_fx_rate"
                extra_patch: dict[str, object] = {"fx_status": fx_status}
                if filled_avg and avg_is_est is not None:
                    extra_patch["fx_avg_is_estimate"] = avg_is_est

                cur.execute(
                    """
                    UPDATE financial_highlights
                    SET fx_closing_rate_used    = %s,
                        fx_average_rate_used    = %s,
                        revenue_idr             = CASE WHEN %s::numeric IS NOT NULL AND revenue IS NOT NULL THEN ROUND(revenue * %s, 2) ELSE NULL END,
                        net_income_parent_idr   = CASE WHEN %s::numeric IS NOT NULL AND net_income_parent IS NOT NULL THEN ROUND(net_income_parent * %s, 2) ELSE NULL END,
                        total_assets_idr        = CASE WHEN %s::numeric IS NOT NULL AND total_assets IS NOT NULL THEN ROUND(total_assets * %s, 2) ELSE NULL END,
                        total_equity_parent_idr = CASE WHEN %s::numeric IS NOT NULL AND total_equity_parent IS NOT NULL THEN ROUND(total_equity_parent * %s, 2) ELSE NULL END,
                        extra_metrics           = COALESCE(extra_metrics, '{}'::jsonb) || %s,
                        computed_at             = now()
                    WHERE report_id = %s
                    """,
                    (
                        new_close, new_avg,
                        new_avg, new_avg,
                        new_avg, new_avg,
                        new_close, new_close,
                        new_close, new_close,
                        Jsonb(extra_patch),
                        rep_id,
                    ),
                )
                updated_count += 1

        conn.commit()
    print(f"FX sync & IDR backfill selesai: {updated_count} laporan non-IDR diperbarui.")


if __name__ == "__main__":
    main()
