"use client";

import { Loader2, Lock, LogIn, Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GraphTheme } from "../helpers/graphStyles";
import { useNetworkGraph, useNodeSearch, useSelectedNode } from "../hooks";
import {
  getNetworkSubgraph,
  trackSourceVisit,
} from "../services/networkAnalysisApi";
import type { NetworkNode } from "../types";
import { GraphToolbar } from "./GraphToolbar";
import { NetworkGraph } from "./NetworkGraph";
import { NodeDetailPanel } from "./NodeDetailPanel";

interface NetworkAnalysisPageProps {
  initialNodeId?: string | null;
  theme?: GraphTheme;
  isLoggedIn?: boolean;
  userToken?: string;
  onOpenLogin?: () => void;
}

export function NetworkAnalysisPage({
  initialNodeId,
  theme = "dark",
  isLoggedIn = true,
  userToken,
  onOpenLogin = () => {},
}: NetworkAnalysisPageProps = {}) {
  const [relationshipDepth, setRelationshipDepth] = useState(1);
  const [appliedDepth, setAppliedDepth] = useState(1);
  const [zoomPercent, setZoomPercent] = useState(50);
  const [isSubgraphLoading, setIsSubgraphLoading] = useState(false);
  const requestSeqRef = useRef(0);
  const handledInitialNodeRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  const { data, error, isLoading, progress, setData } = useNetworkGraph({
    enabled: isLoggedIn,
    token: userToken,
  });
  const { query, results, setQuery } = useNodeSearch({
    enabled: isLoggedIn,
    token: userToken,
  });
  const { relationships, selectedNode, selectedNodeId, setSelectedNodeId } =
    useSelectedNode(data?.nodes, data?.edges, appliedDepth);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const selectNodeAndLoadSubgraph = useCallback(
    async (targetNodeId: string, depth: number) => {
      if (!isLoggedIn) {
        return;
      }

      const requestId = ++requestSeqRef.current;
      setIsSubgraphLoading(true);

      try {
        const subgraph = await getNetworkSubgraph(
          targetNodeId,
          depth,
          undefined,
          userToken,
        );

        if (!isMountedRef.current || requestId !== requestSeqRef.current) {
          return;
        }

        setData(subgraph);
        setAppliedDepth(depth);
        setSelectedNodeId(targetNodeId);
      } catch {
        if (!isMountedRef.current || requestId !== requestSeqRef.current) {
          return;
        }

        if (data?.nodes.some((node) => node.id === targetNodeId)) {
          setAppliedDepth(depth);
          setSelectedNodeId(targetNodeId);
        }
      } finally {
        if (isMountedRef.current && requestId === requestSeqRef.current) {
          setIsSubgraphLoading(false);
        }
      }
    },
    [data?.nodes, isLoggedIn, setData, setSelectedNodeId, userToken],
  );

  const handleSelectNode = useCallback(
    (nodeId: string | null) => {
      if (!nodeId) {
        requestSeqRef.current += 1;
        setIsSubgraphLoading(false);
        setSelectedNodeId(null);
        return;
      }

      void selectNodeAndLoadSubgraph(nodeId, relationshipDepth);
    },
    [relationshipDepth, selectNodeAndLoadSubgraph, setSelectedNodeId],
  );

  const handleSelectSearchResult = useCallback(
    (node: NetworkNode) => {
      setQuery("");
      void selectNodeAndLoadSubgraph(node.id, relationshipDepth);
    },
    [relationshipDepth, selectNodeAndLoadSubgraph, setQuery],
  );

  const handleChangeRelationshipDepth = useCallback(
    (nextDepth: number) => {
      setRelationshipDepth(nextDepth);

      if (selectedNodeId) {
        void selectNodeAndLoadSubgraph(selectedNodeId, nextDepth);
      } else {
        setAppliedDepth(nextDepth);
      }
    },
    [selectedNodeId, selectNodeAndLoadSubgraph],
  );

  // If an initialNodeId is passed from outside (e.g. from NewsCard ticker click), resolve and select it once graph is ready
  useEffect(() => {
    if (!initialNodeId) {
      handledInitialNodeRef.current = null;
      return;
    }

    if (!isLoggedIn || !data?.nodes?.length) {
      return;
    }

    if (handledInitialNodeRef.current === initialNodeId) {
      return;
    }

    const clean = initialNodeId.toUpperCase().trim();
    const matched = data.nodes.find(
      (n) =>
        n.id.toUpperCase() === clean ||
        n.id.toUpperCase() === `COMPANY:${clean}` ||
        n.label.toUpperCase() === clean,
    );

    handledInitialNodeRef.current = initialNodeId;
    const targetId = matched ? matched.id : initialNodeId;
    void selectNodeAndLoadSubgraph(targetId, relationshipDepth);
  }, [
    data?.nodes,
    initialNodeId,
    isLoggedIn,
    relationshipDepth,
    selectNodeAndLoadSubgraph,
  ]);

  useEffect(() => {
    const source = new URLSearchParams(window.location.search)
      .get("source")
      ?.trim();

    if (!source) {
      return;
    }

    trackSourceVisit(
      source,
      window.location.pathname + window.location.search,
    ).catch(() => {});
  }, []);

  const isDark = theme === "dark";
  const shellClass = isDark
    ? "bg-stone-950 text-stone-100"
    : "bg-white text-stone-900";

  const controlWidgetBg = isDark
    ? "border-stone-800 bg-stone-950/90 text-stone-100 shadow-xl backdrop-blur-md"
    : "border-stone-200 bg-white/95 text-stone-900 shadow-xl backdrop-blur-md";

  // 1. Gated / Locked State if user is not logged in
  if (!isLoggedIn) {
    return (
      <main
        className={`flex h-[calc(100dvh-3.25rem)] w-full flex-col items-center justify-center p-6 text-center overflow-hidden ${shellClass}`}
      >
        <div className="flex max-w-sm flex-col items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-full border ${
              isDark
                ? "border-stone-800 bg-stone-900 text-red-400"
                : "border-stone-200 bg-stone-100 text-stone-700"
            }`}
          >
            <Lock className="h-5 w-5" />
          </div>

          <div className="flex flex-col gap-1">
            <h2 className="text-base font-bold tracking-tight">
              Eksplorasi Network Graph Terkunci
            </h2>
            <p
              className={`text-xs leading-relaxed ${
                isDark ? "text-stone-400" : "text-stone-500"
              }`}
            >
              Silakan masuk terlebih dahulu untuk mengakses visualisasi jejaring
              kepemilikan saham IDX.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenLogin}
            className={`mt-2 flex items-center justify-center gap-2 py-2 px-5 text-xs font-bold transition-all cursor-pointer ${
              isDark
                ? "bg-red-600 text-white hover:bg-red-500 shadow-xs"
                : "bg-red-600 text-white hover:bg-red-700 shadow-xs"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Masuk</span>
          </button>
        </div>
      </main>
    );
  }

  // 2. Loading State
  if (isLoading) {
    const percent = progress?.percent ?? 0;

    return (
      <main
        className={`grid h-full min-h-[calc(100dvh-3.25rem)] w-full place-items-center p-6 overflow-hidden ${shellClass}`}
      >
        <div className="flex flex-col items-center gap-3.5 w-full max-w-xs px-4">
          {/* <SquareDashedKanban animate loop size={38} /> */}

          <div className="flex flex-col items-center gap-2 text-center w-full">
            <span
              className={`text-xs font-semibold tracking-wide ${
                isDark ? "text-stone-300" : "text-stone-700"
              }`}
            >
              Memuat...
            </span>

            {/* Real Progress Bar */}
            <div
              className={`h-1.5 w-full overflow-hidden rounded-full ${
                isDark ? "bg-stone-800" : "bg-stone-200"
              }`}
            >
              <div
                className={`h-full transition-all duration-100 ease-out ${
                  isDark ? "bg-stone-300" : "bg-stone-800"
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>

            {/* Percentage Only */}
            <span
              className={`text-xs font-medium ${
                isDark ? "text-stone-400" : "text-stone-500"
              }`}
            >
              {percent}%
            </span>
          </div>
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main
        className={`h-full min-h-[calc(100dvh-3.25rem)] w-full p-6 overflow-hidden ${shellClass}`}
      >
        {error}
      </main>
    );
  }

  return (
    <div
      className={`relative h-[calc(100dvh-3.25rem)] w-full overflow-hidden select-none ${shellClass}`}
    >
      {/* 1. Cytoscape Graph Canvas */}
      <div className="absolute inset-0">
        <NetworkGraph
          edges={data.edges}
          nodes={data.nodes}
          onChangeZoomPercent={setZoomPercent}
          onSelectNode={handleSelectNode}
          relationshipDepth={appliedDepth}
          selectedNodeId={selectedNodeId}
          theme={theme}
          zoomPercent={zoomPercent}
        />
      </div>

      {/* 2. Independent Floating Overlays - Mobile Max Width & Tablet/Desktop Positioned */}

      {/* A. Top Search & Relationship Depth Toolbar */}
      <div className="absolute top-4 inset-x-4 sm:inset-x-auto sm:left-6 sm:top-6 md:left-8 md:top-8 z-20 pointer-events-auto sm:w-88 max-w-full flex flex-col gap-2">
        <GraphToolbar
          onChangeQuery={setQuery}
          onChangeRelationshipDepth={handleChangeRelationshipDepth}
          onSelectNode={handleSelectSearchResult}
          query={query}
          relationshipDepth={relationshipDepth}
          results={results}
          theme={theme}
          versions={data.versions}
        />

        {isSubgraphLoading && (
          <div
            className={`inline-flex w-fit items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${controlWidgetBg}`}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
            <span>Memuat jaringan relasi...</span>
          </div>
        )}
      </div>

      {/* B. Stable Fixed Zoom Controls (Hidden on mobile touch devices, shown on sm+) */}
      <div
        className={`hidden sm:flex absolute bottom-6 left-6 md:bottom-8 md:left-8 z-20 pointer-events-auto items-center gap-1.5 rounded-lg border p-1.5 ${controlWidgetBg}`}
      >
        <button
          type="button"
          title="Perkecil (Zoom Out)"
          onClick={() => setZoomPercent((prev) => Math.max(0, prev - 10))}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
            isDark
              ? "hover:bg-stone-900 text-stone-300"
              : "hover:bg-stone-100 text-stone-700"
          }`}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="w-11 text-center text-xs font-bold tabular-nums">
          {zoomPercent}%
        </span>

        <button
          type="button"
          title="Perbesar (Zoom In)"
          onClick={() => setZoomPercent((prev) => Math.min(100, prev + 10))}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
            isDark
              ? "hover:bg-stone-900 text-stone-300"
              : "hover:bg-stone-100 text-stone-700"
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <div className="h-4 w-px bg-stone-300 dark:bg-stone-800 mx-0.5" />

        <button
          type="button"
          title="Reset Zoom (50%)"
          onClick={() => setZoomPercent(50)}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
            isDark
              ? "hover:bg-stone-900 text-stone-300"
              : "hover:bg-stone-100 text-stone-700"
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* C. Node Detail Panel - Mobile Max-Width Bottom Sheet & Desktop Right Drawer */}
      {selectedNode && (
        <div className="absolute bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:bottom-6 md:right-8 md:bottom-8 z-30 pointer-events-auto sm:w-96 max-w-full">
          <NodeDetailPanel
            node={selectedNode}
            nodes={data.nodes}
            onClose={() => handleSelectNode(null)}
            relationships={relationships}
            theme={theme}
          />
        </div>
      )}
    </div>
  );
}
