import type {
  FinancialDetailResponse,
  FinancialHighlightsResponse,
  IssuersListResponse,
} from "../types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/backend-api";

export interface FetchIssuersParams {
  q?: string;
  sector?: string;
  hasFinancials?: boolean;
  limit?: number;
}

export async function fetchIssuers(
  params: FetchIssuersParams = {},
  signal?: AbortSignal,
): Promise<IssuersListResponse> {
  const qp = new URLSearchParams();
  if (params.q?.trim()) qp.set("q", params.q.trim());
  if (params.sector && params.sector !== "all") {
    qp.set("sector", params.sector);
  }
  if (params.hasFinancials !== undefined) {
    qp.set("has_financials", String(params.hasFinancials));
  }
  qp.set("limit", String(params.limit ?? 2000));
  const qs = qp.toString();
  const res = await fetch(
    `${API_BASE_URL}/financials/issuers${qs ? `?${qs}` : ""}`,
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    },
  );
  if (!res.ok) {
    throw new Error(`HTTP error ${res.status}`);
  }
  return res.json();
}

export interface FetchHighlightsParams {
  q?: string;
  taxonomyType?: string;
  currency?: string;
  period?: string;
}

export async function fetchFinancialHighlights(
  params: FetchHighlightsParams = {},
  signal?: AbortSignal,
): Promise<FinancialHighlightsResponse> {
  const qp = new URLSearchParams();
  if (params.q?.trim()) qp.set("q", params.q.trim());
  if (params.taxonomyType && params.taxonomyType !== "all") {
    qp.set("taxonomy_type", params.taxonomyType);
  }
  if (params.currency && params.currency !== "all") {
    qp.set("currency", params.currency);
  }
  if (params.period && params.period !== "all") {
    qp.set("period", params.period);
  }
  const qs = qp.toString();
  const res = await fetch(
    `${API_BASE_URL}/financials/highlights${qs ? `?${qs}` : ""}`,
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    },
  );
  if (!res.ok) {
    throw new Error(`HTTP error ${res.status}`);
  }
  return res.json();
}

export async function fetchFinancialDetail(
  ticker: string,
  period?: string,
  signal?: AbortSignal,
): Promise<FinancialDetailResponse> {
  const qp = new URLSearchParams();
  if (period) qp.set("period", period);
  const qs = qp.toString();
  const res = await fetch(
    `${API_BASE_URL}/financials/${encodeURIComponent(ticker)}${qs ? `?${qs}` : ""}`,
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    },
  );
  if (!res.ok) {
    throw new Error(`HTTP error ${res.status}`);
  }
  return res.json();
}
