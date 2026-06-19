"use client";

import { useMemo, useState } from "react";
import type { NetworkEdge, NetworkNode } from "../types";

export function useSelectedNode(
  nodes: NetworkNode[] = [],
  edges: NetworkEdge[] = [],
) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const relationships = useMemo(
    () =>
      edges.filter(
        (edge) =>
          edge.source === selectedNodeId || edge.target === selectedNodeId,
      ),
    [edges, selectedNodeId],
  );

  return {
    relationships,
    selectedNode,
    selectedNodeId,
    setSelectedNodeId,
  };
}
