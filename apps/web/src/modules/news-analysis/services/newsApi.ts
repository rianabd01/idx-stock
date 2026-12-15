import type { NewsArticle } from "../types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/backend-api";

export interface NewsFeedParams {
  q?: string;
  ticker?: string;
  sentiment?: string;
  sector?: string;
  relevance?: string;
  dateFrom?: string | null;
  dateTo?: string | null;
  limit?: number;
  offset?: number;
  cursor?: string | null;
}

export interface NewsFeedResponse {
  ok: boolean;
  total: number;
  limit?: number;
  offset?: number;
  cursor?: string | null;
  next_cursor?: string | null;
  has_more?: boolean;
  sectors: string[];
  articles: NewsArticle[];
}

export async function fetchNewsFeed(
  params: NewsFeedParams = {},
  signal?: AbortSignal,
): Promise<{
  articles: NewsArticle[];
  sectors: string[];
  total: number;
  hasMore: boolean;
  nextCursor?: string | null;
}> {
  try {
    const queryParams = new URLSearchParams();
    if (params.q?.trim()) {
      queryParams.set("q", params.q.trim());
    }
    if (params.ticker?.trim()) {
      queryParams.set("ticker", params.ticker.trim());
    }
    if (params.sentiment && params.sentiment !== "all") {
      queryParams.set("sentiment", params.sentiment);
    }
    if (params.sector && params.sector !== "all") {
      queryParams.set("sector", params.sector);
    }
    if (params.relevance && params.relevance !== "all") {
      queryParams.set("relevance", params.relevance);
    }
    if (params.dateFrom?.trim()) {
      queryParams.set("date_from", params.dateFrom.trim());
    }
    if (params.dateTo?.trim()) {
      queryParams.set("date_to", params.dateTo.trim());
    }
    if (params.limit !== undefined) {
      queryParams.set("limit", String(params.limit));
    }
    if (params.cursor) {
      queryParams.set("cursor", params.cursor);
    } else if (params.offset !== undefined) {
      queryParams.set("offset", String(params.offset));
    }

    const queryString = queryParams.toString();
    const endpoint = `${API_BASE_URL}/news/articles${
      queryString ? `?${queryString}` : ""
    }`;

    const response = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP error ${response.status}`);
    }

    const data = (await response.json()) as NewsFeedResponse;

    if (data?.articles) {
      const total = data.total ?? data.articles.length;
      const offset = params.offset ?? 0;
      const hasMore =
        typeof data.has_more === "boolean"
          ? data.has_more
          : data.next_cursor
            ? true
            : offset + data.articles.length < total;

      return {
        articles: data.articles,
        sectors: data.sectors ?? [],
        total,
        hasMore,
        nextCursor: data.next_cursor,
      };
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
  }

  return {
    articles: [],
    sectors: [],
    total: 0,
    hasMore: false,
    nextCursor: null,
  };
}
