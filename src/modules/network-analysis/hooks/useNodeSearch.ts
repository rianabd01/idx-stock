"use client";

import { useEffect, useMemo, useState } from "react";
import type { NetworkNode } from "../types";

export function useNodeSearch(nodes: NetworkNode[] = []) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedQuery(query.trim().toLowerCase());
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [query]);

  const results = useMemo(() => {
    if (!debouncedQuery) {
      return [];
    }

    return nodes
      .filter((node) => {
        const searchableText = [
          node.id,
          node.label,
          node.type,
          ...Object.values(node.data),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(debouncedQuery);
      })
      .slice(0, 8);
  }, [debouncedQuery, nodes]);

  return {
    debouncedQuery,
    query,
    results,
    setQuery,
  };
}
