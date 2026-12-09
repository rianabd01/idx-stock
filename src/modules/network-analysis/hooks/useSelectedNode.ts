"use client";

import { useMemo, useState } from "react";
import type { NetworkEdge, NetworkNode } from "../types";

function getNetworkDistances(
  startNodeId: string | null,
  edges: NetworkEdge[],
  maxDepth: number,
) {
  if (!startNodeId) {
    return new Map<string, number>();
  }

  const adjacency = new Map<string, Set<string>>();

  for (const edge of edges) {
    adjacency.set(edge.source, adjacency.get(edge.source) ?? new Set());
    adjacency.set(edge.target, adjacency.get(edge.target) ?? new Set());
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }

  const queue = [{ depth: 0, nodeId: startNodeId }];
  const distances = new Map([[startNodeId, 0]]);

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];

    if (current.depth >= maxDepth) {
      continue;
    }

    for (const neighborId of adjacency.get(current.nodeId) ?? []) {
      if (!distances.has(neighborId)) {
        const depth = current.depth + 1;
        distances.set(neighborId, depth);
        queue.push({ depth, nodeId: neighborId });
      }
    }
  }

  return distances;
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

  const distances = useMemo(
    () => getNetworkDistances(selectedNodeId, edges, relationshipDepth),
    [edges, relationshipDepth, selectedNodeId],
  );
  const relationships = useMemo(
    () =>
      edges.filter(
        (edge) => distances.has(edge.source) && distances.has(edge.target),
      ),
    [distances, edges],
  );

  return {
    distances,
    relationships,
    selectedNode,
    selectedNodeId,
    setSelectedNodeId,
  };
}
