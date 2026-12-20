from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.core.db import get_connection
from app.repositories.financials_repository import (
    get_financial_report_detail,
    list_financial_highlights,
    list_issuers,
)

router = APIRouter(prefix="/financials", tags=["financials"])


@router.get("/issuers")
def get_issuers_list(
    q: Optional[str] = Query(default=None),
    sector: Optional[str] = Query(default=None),
    has_financials: Optional[bool] = Query(default=None),
    limit: int = Query(default=2000, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
):
    with get_connection() as conn:
        return list_issuers(
            conn,
            q=q,
            sector=sector,
            has_financials=has_financials,
            limit=limit,
            offset=offset,
        )


@router.get("/highlights")
def get_highlights_feed(
    q: Optional[str] = Query(default=None),
    taxonomy_type: Optional[str] = Query(default=None),
    currency: Optional[str] = Query(default=None),
    period: Optional[str] = Query(default=None),
    source_mode: str = Query(default="official", pattern="^(official|all)$"),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    with get_connection() as conn:
        return list_financial_highlights(
            conn,
            q=q,
            taxonomy_type=taxonomy_type,
            currency=currency,
            period=period,
            source_mode=source_mode,
            limit=limit,
            offset=offset,
        )


@router.get("/{ticker}")
def get_ticker_financials(
    ticker: str,
    period: Optional[str] = Query(default=None),
    source_mode: str = Query(default="official", pattern="^(official|all)$"),
):
    with get_connection() as conn:
        data = get_financial_report_detail(
            conn,
            ticker=ticker,
            period=period,
            source_mode=source_mode,
        )
        if not data:
            raise HTTPException(
                status_code=404,
                detail=f"Laporan keuangan untuk emiten '{ticker.upper()}' tidak ditemukan.",
            )
        return data
