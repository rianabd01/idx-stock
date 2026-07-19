"use client";

import { useCallback, useEffect, useState } from "react";
import { SquareDashedKanban } from "@/components/animate-ui/icons/square-dashed-kanban";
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

export function NetworkAnalysisPage() {
  const [theme, setTheme] = useState<GraphTheme>("dark");
  const [relationshipDepth, setRelationshipDepth] = useState(1);
  const [zoomPercent, setZoomPercent] = useState(50);
  const { data, error, isLoading, setData } = useNetworkGraph();
  const { query, results, setQuery } = useNodeSearch();
  const { relationships, selectedNode, selectedNodeId, setSelectedNodeId } =
    useSelectedNode(data?.nodes, data?.edges, relationshipDepth);

  const handleSelectNode = useCallback(
    (nodeId: string | null) => {
      setSelectedNodeId(nodeId);
    },
    [setSelectedNodeId],
  );

  const handleSelectSearchResult = useCallback(
    (node: NetworkNode) => {
      setSelectedNodeId(node.id);
      setQuery("");
    },
    [setQuery, setSelectedNodeId],
  );

  const handleToggleTheme = useCallback(() => {
    setTheme((currentTheme) => (currentTheme === "dark" ? "light" : "dark"));
  }, []);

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

  useEffect(() => {
    let isMounted = true;

    async function loadSelectedSubgraph() {
      if (!selectedNodeId) {
        return;
      }

      const subgraph = await getNetworkSubgraph(
        selectedNodeId,
        relationshipDepth,
      );
      if (isMounted) {
        setData(subgraph);
      }
    }

    loadSelectedSubgraph();

    return () => {
      isMounted = false;
    };
  }, [relationshipDepth, selectedNodeId, setData]);

  const shellClass =
    theme === "dark"
      ? "bg-stone-950 text-stone-100"
      : "bg-stone-100 text-stone-900";

  if (isLoading) {
    return (
      <main
        className={`grid min-h-screen place-items-center p-6 ${shellClass}`}
      >
        <div className="flex flex-col items-center gap-3">
          <SquareDashedKanban animate loop size={42} />
          {/* <p className="text-sm text-stone-400">Memuat graph...</p> */}
        </div>
      </main>
    );
  }

  if (error || !data) {
    return <main className={`min-h-screen p-6 ${shellClass}`}>{error}</main>;
  }

  return (
    <main
      className={`relative h-screen w-screen overflow-hidden ${shellClass}`}
    >
      <div className="absolute inset-0">
        <NetworkGraph
          edges={data.edges}
          nodes={data.nodes}
          onChangeZoomPercent={setZoomPercent}
          onSelectNode={handleSelectNode}
          relationshipDepth={relationshipDepth}
          selectedNodeId={selectedNodeId}
          theme={theme}
          zoomPercent={zoomPercent}
        />
      </div>

      <div className="pointer-events-none absolute inset-0 z-10 p-4 lg:p-6">
        <div className="pointer-events-auto relative w-full max-w-md">
          <GraphToolbar
            onChangeQuery={setQuery}
            onChangeRelationshipDepth={setRelationshipDepth}
            onSelectNode={handleSelectSearchResult}
            onToggleTheme={handleToggleTheme}
            query={query}
            relationshipDepth={relationshipDepth}
            results={results}
            theme={theme}
            versions={data.versions}
          />
        </div>
        {/* 
        <div className="pointer-events-auto absolute top-4 right-4 left-4 mt-[220px] lg:top-6 lg:right-6 lg:left-auto lg:mt-0 lg:w-[460px]">
          <MetricsSummary summary={data.summary} theme={theme} />
        </div> */}

        <div
          className={`w-12 pointer-events-auto absolute top-1/2 right-4 flex -translate-y-1/2 flex-col items-center gap-3 rounded-md border px-3 py-4 shadow-lg backdrop-blur-md lg:right-6 ${
            theme === "dark"
              ? "border-stone-700/55 bg-stone-950/52 text-stone-100 shadow-stone-950/20"
              : "border-stone-300/55 bg-stone-50/58 text-stone-900 shadow-stone-300/20"
          }`}
        >
          <span className="text-xs tabular-nums relative">{zoomPercent}%</span>
          <input
            aria-label="Zoom graph"
            className="h-36 w-2 cursor-pointer accent-stone-400 [writing-mode:vertical-lr]"
            max={100}
            min={0}
            onChange={(event) => setZoomPercent(Number(event.target.value))}
            type="range"
            value={zoomPercent}
          />
        </div>

        <div className="pointer-events-auto absolute right-4 bottom-4 left-4 lg:right-6 lg:bottom-6 lg:left-auto lg:w-[420px]">
          <NodeDetailPanel
            node={selectedNode}
            nodes={data.nodes}
            relationships={relationships}
            theme={theme}
          />
        </div>
      </div>
    </main>
  );
}
