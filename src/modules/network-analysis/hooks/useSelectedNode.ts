"use client";

import { useMemo, useState } from "react";
import type { NetworkEdge, NetworkNode } from "../types";

function getDepthLimitedNodeIds(
  startNodeId: string | null,
  edges: NetworkEdge[],
  maxDepth: number,
) {
  if (!startNodeId) {
    return new Set<string>();
  }

  const adjacency = new Map<string, Set<string>>();

  for (const edge of edges) {
    adjacency.set(edge.source, adjacency.get(edge.source) ?? new Set());
    adjacency.set(edge.target, adjacency.get(edge.target) ?? new Set());
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }

  const queue = [{ depth: 0, nodeId: startNodeId }];
  const visited = new Set([startNodeId]);

  while (queue.length > 0) {
    const current = queue.shift();

    if (!current || current.depth >= maxDepth) {
      continue;
    }

    for (const neighborId of adjacency.get(current.nodeId) ?? []) {
      if (!visited.has(neighborId)) {
        visited.add(neighborId);
        queue.push({ depth: current.depth + 1, nodeId: neighborId });
      }
    }
  }

  return visited;
}

export function useSelectedNode(
  nodes: NetworkNode[] = [],
  edges: NetworkEdge[] = [],
  relationshipDepth = 1,
) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const relationships = useMemo(() => {
    const visibleNodeIds = getDepthLimitedNodeIds(
      selectedNodeId,
      edges,
      relationshipDepth,
    );

    return edges.filter(
      (edge) =>
        visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target),
    );
  }, [edges, relationshipDepth, selectedNodeId]);

  return {
    relationships,
    selectedNode,
    selectedNodeId,
    setSelectedNodeId,
  };
}
