"use client";

import { useCallback } from "react";
import { useNetworkGraph, useNodeSearch, useSelectedNode } from "../hooks";
import type { NetworkNode } from "../types";
import { GraphToolbar } from "./GraphToolbar";
import { MetricsSummary } from "./MetricsSummary";
import { NetworkGraph } from "./NetworkGraph";
import { NodeDetailPanel } from "./NodeDetailPanel";

export function NetworkAnalysisPage() {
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

  if (isLoading) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">Memuat graph...</main>
    );
  }

  if (error || !data) {
    return <main className="min-h-screen bg-slate-50 p-6">{error}</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <GraphToolbar
          onChangeQuery={setQuery}
          onSelectNode={handleSelectSearchResult}
          query={query}
          results={results}
          versions={data.versions}
        />
        <MetricsSummary summary={data.summary} />
        <section className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <NetworkGraph
            edges={data.edges}
            nodes={data.nodes}
            onSelectNode={handleSelectNode}
            selectedNodeId={selectedNodeId}
          />
          <NodeDetailPanel node={selectedNode} relationships={relationships} />
        </section>
      </div>
    </main>
  );
}
