"use client";

import { useEffect, useState } from "react";
import { searchNetworkNodes } from "../services/networkAnalysisApi";
import type { NetworkNode } from "../types";

interface UseNodeSearchOptions {
  enabled?: boolean;
  token?: string;
}

export function useNodeSearch(options: UseNodeSearchOptions = {}) {
  const { enabled = true, token } = options;
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [results, setResults] = useState<NetworkNode[]>([]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [query]);

  useEffect(() => {
    let isMounted = true;

    async function search() {
      if (!enabled || !debouncedQuery) {
        setResults([]);
        return;
      }

      try {
        const nodes = await searchNetworkNodes(debouncedQuery, token);
        if (isMounted) {
          setResults(nodes);
        }
      } catch {
        if (isMounted) {
          setResults([]);
        }
      }
    }

    search();

    return () => {
      isMounted = false;
    };
  }, [debouncedQuery, enabled, token]);

  return {
    debouncedQuery,
    query,
    results,
    setQuery,
  };
}
