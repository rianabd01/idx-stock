"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchNewsFeed, type NewsFeedParams } from "../services/newsApi";
import type { NewsArticle, NewsFilterState } from "../types";

export function useNewsFeed(filter: NewsFilterState) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const loadFeed = useCallback(
    async (currentFilter: NewsFilterState, isInitial = false) => {
      // Abort any ongoing request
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
        };

        const result = await fetchNewsFeed(params, signal);
        setArticles(result.articles);
        if (result.sectors.length > 0) {
          setSectors(result.sectors);
        }
        setTotal(result.total);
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

  // Debounced effect whenever filter changes
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // If typing search query, debounce 350ms; if clicking category/filter, trigger immediately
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
    isLoading,
    isSearching,
    refresh: () => loadFeed(filter),
  };
}
