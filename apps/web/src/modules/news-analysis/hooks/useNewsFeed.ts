"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchNewsFeed, type NewsFeedParams } from "../services/newsApi";
import type { NewsArticle, NewsFilterState } from "../types";

const PAGE_SIZE = 15;

export function useNewsFeed(filter: NewsFilterState) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  const nextCursorRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const loadMoreAbortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const loadFeed = useCallback(
    async (currentFilter: NewsFilterState, isInitial = false) => {
      // Abort any ongoing primary request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      if (isInitial) {
        setIsLoading(true);
      } else {
        setIsSearching(true);
      }

      try {
        const params: NewsFeedParams = {
          q: currentFilter.query,
          ticker: currentFilter.selectedTicker || undefined,
          sentiment: currentFilter.sentiment,
          sector: currentFilter.sector,
          relevance: currentFilter.relevance,
          dateFrom: currentFilter.dateFrom,
          dateTo: currentFilter.dateTo,
          limit: PAGE_SIZE,
          offset: 0,
        };

        const result = await fetchNewsFeed(params, signal);
        setArticles(result.articles);
        nextCursorRef.current = result.nextCursor ?? null;
        if (result.sectors.length > 0) {
          setSectors(result.sectors);
        }
        setTotal(result.total);
        setHasMore(result.hasMore);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      } finally {
        setIsLoading(false);
        setIsSearching(false);
      }
    },
    [],
  );

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || isLoading || isSearching) {
      return;
    }

    if (loadMoreAbortControllerRef.current) {
      loadMoreAbortControllerRef.current.abort();
    }
    loadMoreAbortControllerRef.current = new AbortController();
    const signal = loadMoreAbortControllerRef.current.signal;

    setIsLoadingMore(true);

    try {
      const params: NewsFeedParams = {
        q: filter.query,
        ticker: filter.selectedTicker || undefined,
        sentiment: filter.sentiment,
        sector: filter.sector,
        relevance: filter.relevance,
        dateFrom: filter.dateFrom,
        dateTo: filter.dateTo,
        limit: PAGE_SIZE,
        cursor: nextCursorRef.current,
        offset: nextCursorRef.current ? undefined : articles.length,
      };

      const result = await fetchNewsFeed(params, signal);
      nextCursorRef.current = result.nextCursor ?? null;
      if (result.articles.length > 0) {
        // Prevent duplicate article IDs if appended
        setArticles((prev) => {
          const existingIds = new Set(prev.map((a) => a.id));
          const uniqueNew = result.articles.filter(
            (a) => !existingIds.has(a.id),
          );
          return [...prev, ...uniqueNew];
        });
      }
      if (result.total > 0) {
        setTotal(result.total);
      }
      setHasMore(result.hasMore);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
    } finally {
      setIsLoadingMore(false);
    }
  }, [articles.length, filter, hasMore, isLoading, isLoadingMore, isSearching]);

  // Debounced effect whenever filter changes
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // If typing search query, debounce 350ms; if clicking category/date/filter, trigger immediately
    const delay = filter.query ? 350 : 0;

    debounceTimerRef.current = setTimeout(() => {
      loadFeed(filter);
    }, delay);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [filter, loadFeed]);

  return {
    articles,
    sectors,
    total,
    hasMore,
    isLoading,
    isSearching,
    isLoadingMore,
    loadMore,
  };
}
