"use client";

import { useEffect, useState } from "react";
import { getNetworkGraph } from "../services/networkAnalysisApi";
import type { NetworkGraphResponse } from "../types";

export function useNetworkGraph() {
  const [data, setData] = useState<NetworkGraphResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadGraph() {
      try {
        const graph = await getNetworkGraph();

        if (isMounted) {
          setData(graph);
        }
      } catch {
        if (isMounted) {
          setError("Gagal memuat data graph.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadGraph();

    return () => {
      isMounted = false;
    };
  }, []);

  return { data, error, isLoading, setData };
}
