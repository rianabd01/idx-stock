"use client";

import { useCallback, useState } from "react";
import type { GraphTheme } from "../helpers/graphStyles";
import { useNetworkGraph, useNodeSearch, useSelectedNode } from "../hooks";
import type { NetworkNode } from "../types";
import { GraphToolbar } from "./GraphToolbar";
import { MetricsSummary } from "./MetricsSummary";
import { NetworkGraph } from "./NetworkGraph";
import { NodeDetailPanel } from "./NodeDetailPanel";

export function NetworkAnalysisPage() {
  const [theme, setTheme] = useState<GraphTheme>("dark");
  const [relationshipDepth, setRelationshipDepth] = useState(2);
  const [zoomPercent, setZoomPercent] = useState(50);
  const { data, error, isLoading } = useNetworkGraph();
  const { query, results, setQuery } = useNodeSearch(data?.nodes);
  const { relationships, selectedNode, selectedNodeId, setSelectedNodeId } =
    useSelectedNode(data?.nodes, data?.edges);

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

  const shellClass =
    theme === "dark"
      ? "bg-stone-950 text-stone-100"
      : "bg-stone-100 text-stone-900";

  if (isLoading) {
    return (
      <main className={`min-h-screen p-6 ${shellClass}`}>Memuat graph...</main>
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

        <div className="pointer-events-auto absolute top-4 right-4 left-4 mt-[220px] lg:top-6 lg:right-6 lg:left-auto lg:mt-0 lg:w-[460px]">
          <MetricsSummary summary={data.summary} theme={theme} />
        </div>

        <div className="pointer-events-auto absolute top-1/2 right-4 flex -translate-y-1/2 flex-col items-center gap-3 rounded-md border border-stone-700/70 bg-stone-950/76 px-3 py-4 text-stone-200 shadow-lg backdrop-blur-xl lg:right-6">
          <span className="text-xs tabular-nums">{zoomPercent}%</span>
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
            relationships={relationships}
            theme={theme}
          />
        </div>
      </div>
    </main>
  );
}
