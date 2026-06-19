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
      ? "bg-slate-950 text-white"
      : "bg-slate-100 text-slate-950";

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
          onSelectNode={handleSelectNode}
          relationshipDepth={relationshipDepth}
          selectedNodeId={selectedNodeId}
          theme={theme}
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
