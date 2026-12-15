import type { ElementDefinition } from "cytoscape";
import { formatLocales, type Locale } from "@/lib/locales";
import type { NetworkEdge, NetworkNode } from "../types";
import { networkNodeRadius } from "./networkLayout";

export function toCytoscapeElements(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  selectedNodeId: string | null,
  locale: Locale,
): ElementDefinition[] {
  const percent = new Intl.NumberFormat(formatLocales[locale], {
    style: "percent",
    maximumFractionDigits: 2,
  });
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
        label: percent.format(edge.data.percentage / 100),
        percentage: edge.data.percentage,
      },
    })),
  ];
}
