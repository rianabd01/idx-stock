import type { ElementDefinition } from "cytoscape";
import type { NetworkEdge, NetworkNode } from "../types";
import { networkNodeRadius } from "./networkLayout";

export function toCytoscapeElements(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  selectedNodeId: string | null,
): ElementDefinition[] {
  return [
    ...nodes.map((node) => ({
      data: {
        id: node.id,
        label: node.label,
        type: node.type,
        diameter:
          2 *
          networkNodeRadius(
            node.metrics.degree,
            node.id === selectedNodeId
              ? "selected"
              : selectedNodeId
                ? "focused"
                : "overview",
          ),
      },
      position: node.position,
    })),
    ...edges.map((edge) => ({
      data: {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: `${edge.data.percentage}%`,
        percentage: edge.data.percentage,
      },
    })),
  ];
}
