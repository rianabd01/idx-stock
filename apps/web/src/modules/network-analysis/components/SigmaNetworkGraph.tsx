"use client";

import { createEdgeCurveProgram } from "@sigma/edge-curve";
import Graph from "graphology";
import { useEffect, useRef } from "react";
import Sigma from "sigma";
import { drawDiscNodeHover, drawDiscNodeLabel } from "sigma/rendering";
import { useI18n } from "@/i18n/I18nProvider";
import { formatLocales, type Locale } from "@/lib/locales";
import {
  type GraphTheme,
  getNetworkHoverColor,
  getNetworkNodeColor,
} from "../helpers/graphStyles";
import {
  networkNodeRadius,
  RADIAL_LAYOUT_NODE_LIMIT,
} from "../helpers/networkLayout";
import type { NetworkEdge, NetworkNode } from "../types";

const CurvedOwnershipArrow = createEdgeCurveProgram({
  arrowHead: {
    extremity: "target",
    lengthToThicknessRatio: 5.5,
    widenessToThicknessRatio: 4.3,
  },
});

export type SigmaNetworkGraphProps = {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  selectedNodeId: string | null;
  theme: GraphTheme;
  zoomPercent: number;
  onChangeZoomPercent: (zoomPercent: number) => void;
  onSelectNode: (nodeId: string | null) => void;
};

function createGraph(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  selectedNodeId: string | null,
  locale: Locale,
) {
  const graph = new Graph({
    type: "directed",
    multi: true,
    allowSelfLoops: false,
  });
  const percent = new Intl.NumberFormat(formatLocales[locale], {
    style: "percent",
    maximumFractionDigits: 2,
  });

  for (const node of nodes) {
    graph.addNode(node.id, {
      x: node.position.x,
      y: -node.position.y,
      label: node.label,
      kind: node.type,
      size: networkNodeRadius(
        node.metrics.degree,
        node.id === selectedNodeId
          ? "selected"
          : selectedNodeId
            ? "focused"
            : "overview",
      ),
    });
  }

  for (const edge of edges) {
    const { id, source, target, data } = edge;
    if (source === target || !graph.hasNode(source) || !graph.hasNode(target)) {
      continue;
    }
    graph.addEdgeWithKey(id, source, target, {
      label: percent.format(data.percentage / 100),
      size: Math.min(2, 0.5 + Math.sqrt(data.percentage) / 6),
      curvature: 0.16,
    });
  }

  return graph;
}

export default function SigmaNetworkGraph({
  nodes,
  edges,
  selectedNodeId,
  theme,
  zoomPercent,
  onChangeZoomPercent,
  onSelectNode,
}: SigmaNetworkGraphProps) {
  const { locale, m } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<Sigma | null>(null);
  const hoverRef = useRef<{
    nodeId: string;
    neighbors: Set<string>;
    edges: Set<string>;
  } | null>(null);
  const handlersRef = useRef({
    onSelectNode,
    onChangeZoomPercent,
    selectedNodeId,
  });

  useEffect(() => {
    handlersRef.current = { onSelectNode, onChangeZoomPercent, selectedNodeId };
  }, [onSelectNode, onChangeZoomPercent, selectedNodeId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new Sigma(new Graph(), container, {
      defaultEdgeType: "curved",
      edgeProgramClasses: { curved: CurvedOwnershipArrow },
      defaultDrawNodeLabel: (context, data, settings) => {
        const label = data.label;
        drawDiscNodeLabel(
          context,
          label && label.length > 22
            ? { ...data, label: `${label.slice(0, 21).trimEnd()}…` }
            : data,
          settings,
        );
      },
      defaultDrawNodeHover: (context, data, settings) => {
        drawDiscNodeHover(context, data, {
          ...settings,
          labelColor: { color: "#292524" },
        });
      },
      hideLabelsOnMove: true,
      labelRenderedSizeThreshold: 6.5,
      labelGridCellSize: 96,
      labelDensity: 0.8,
      labelSize: 12,
      stagePadding: 52,
      minEdgeThickness: 0.6,
      minCameraRatio: 1 / 16,
      maxCameraRatio: 16,
      zIndex: true,
    });
    rendererRef.current = renderer;
    renderer.on("clickNode", ({ node }) => {
      const handlers = handlersRef.current;
      handlers.onSelectNode(node === handlers.selectedNodeId ? null : node);
    });
    renderer.on("clickStage", () => handlersRef.current.onSelectNode(null));
    renderer.on("enterNode", ({ node }) => {
      const graph = renderer.getGraph();
      hoverRef.current = {
        nodeId: node,
        neighbors: new Set(graph.neighbors(node)),
        edges: new Set(graph.edges(node)),
      };
      container.style.cursor = "pointer";
      renderer.scheduleRefresh();
    });
    renderer.on("leaveNode", () => {
      hoverRef.current = null;
      container.style.cursor = "";
      renderer.scheduleRefresh();
    });
    const camera = renderer.getCamera();
    let previousRatio = camera.ratio;
    camera.on("updated", ({ ratio }) => {
      if (ratio === previousRatio) return;
      previousRatio = ratio;
      handlersRef.current.onChangeZoomPercent(
        Math.round(50 - Math.log2(ratio) * 12.5),
      );
    });

    return () => {
      rendererRef.current = null;
      container.style.cursor = "";
      renderer.kill();
    };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    hoverRef.current = null;
    if (containerRef.current) containerRef.current.style.cursor = "";
    renderer.setGraph(createGraph(nodes, edges, selectedNodeId, locale));
    const focusedRadius =
      selectedNodeId && nodes.length <= RADIAL_LAYOUT_NODE_LIMIT
        ? Math.max(
            32,
            ...nodes.map(({ position }) =>
              Math.max(Math.abs(position.x), Math.abs(position.y)),
            ),
          )
        : null;
    renderer.setCustomBBox(
      focusedRadius
        ? {
            x: [-focusedRadius, focusedRadius],
            y: [-focusedRadius, focusedRadius],
          }
        : null,
    );
    renderer.getCamera().setState({ x: 0.5, y: 0.5 });
    renderer.refresh();
  }, [edges, locale, nodes, selectedNodeId]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const dark = theme === "dark";
    const focused = selectedNodeId !== null;
    const hoverColor = getNetworkHoverColor(theme);
    renderer.setSettings({
      renderEdgeLabels: focused && edges.length <= 100,
      defaultEdgeColor: focused
        ? dark
          ? "#94a3b8"
          : "#64748b"
        : dark
          ? "#475569"
          : "#94a3b8",
      minEdgeThickness: focused ? 1.3 : 0.6,
      labelRenderedSizeThreshold: focused && nodes.length <= 30 ? 2 : 6.5,
      labelColor: { color: dark ? "#e7e5e4" : "#292524" },
      edgeLabelColor: { color: dark ? "#e7e5e4" : "#292524" },
      nodeReducer: (id, attributes) => {
        const hover = hoverRef.current;
        const hovered = hover?.nodeId === id;
        const neighbor = hover?.neighbors.has(id);
        const selected = id === selectedNodeId;
        return {
          ...attributes,
          color:
            hovered || neighbor
              ? hoverColor
              : getNetworkNodeColor(attributes.kind, theme, selected),
          forceLabel: selected,
          zIndex: hovered ? 3 : neighbor ? 2 : selected ? 1 : 0,
        };
      },
      edgeReducer: (id, attributes) =>
        hoverRef.current?.edges.has(id)
          ? { ...attributes, color: hoverColor, zIndex: 1 }
          : attributes,
    });
  }, [edges.length, nodes.length, selectedNodeId, theme]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const camera = renderer.getCamera();
    const currentPercent = Math.round(50 - Math.log2(camera.ratio) * 12.5);
    if (currentPercent !== zoomPercent) {
      camera.setState({ ratio: 2 ** ((50 - zoomPercent) / 12.5) });
    }
  }, [zoomPercent]);

  return (
    <section
      ref={containerRef}
      className="h-full w-full"
      aria-label={m.graph.canvas}
    />
  );
}
