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
  const [completed, setCompleted] = useState<{
    term: string;
    token?: string;
    nodes: NetworkNode[];
  } | null>(null);
  const term = query.trim();
  const hasResults =
    enabled && completed?.term === term && completed.token === token;

  useEffect(() => {
    setCompleted(null);
    if (!enabled || !term) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      let nodes: NetworkNode[] = [];

      try {
        nodes = await searchNetworkNodes(term, token, controller.signal);
      } catch {
        // Keep the autocomplete empty when the search fails.
      }

      if (!controller.signal.aborted) setCompleted({ term, token, nodes });
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [enabled, term, token]);

  return {
    query,
    isSearching: enabled && Boolean(term) && !hasResults,
    results: hasResults ? completed.nodes : [],
    setQuery,
  };
}
