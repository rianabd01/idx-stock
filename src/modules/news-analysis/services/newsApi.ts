import type { NewsArticle } from "../types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/backend-api";

export interface NewsFeedParams {
  q?: string;
  ticker?: string;
  sentiment?: string;
  sector?: string;
}

export interface NewsFeedResponse {
  ok: boolean;
  total: number;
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
      return {
        articles: data.articles,
        sectors: data.sectors ?? [],
        total: data.total ?? data.articles.length,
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
  };
}
