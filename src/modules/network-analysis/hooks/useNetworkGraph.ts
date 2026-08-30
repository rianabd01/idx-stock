"use client";

import { useEffect, useState } from "react";
import { getNetworkGraph } from "../services/networkAnalysisApi";
import type { NetworkFetchProgress, NetworkGraphResponse } from "../types";

interface UseNetworkGraphOptions {
  enabled?: boolean;
  token?: string;
}

export function useNetworkGraph(options: UseNetworkGraphOptions = {}) {
  const { enabled = true, token } = options;
  const [data, setData] = useState<NetworkGraphResponse | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [progress, setProgress] = useState<NetworkFetchProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      setData(null);
      setProgress(null);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setError(null);

    async function loadGraph() {
      try {
        const graph = await getNetworkGraph((p) => {
          if (isMounted) {
            setProgress(p);
          }
        }, token);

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
  }, [enabled, token]);

  return { data, error, isLoading, progress, setData };
}
