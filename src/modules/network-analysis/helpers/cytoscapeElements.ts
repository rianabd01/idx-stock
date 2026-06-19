import type { ElementDefinition } from "cytoscape";
import type { NetworkEdge, NetworkNode } from "../types";

export function toCytoscapeElements(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
): ElementDefinition[] {
  return [
    ...nodes.map((node) => ({
      data: {
        id: node.id,
        label: node.label,
        type: node.type,
        pagerank: node.metrics.pagerank,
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
