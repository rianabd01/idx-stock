"use client";

import cytoscape, { type Core } from "cytoscape";
import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { toCytoscapeElements } from "../helpers/cytoscapeElements";
import { graphLayout } from "../helpers/graphLayout";
import { getGraphStyles } from "../helpers/graphStyles";
import type { SigmaNetworkGraphProps } from "./SigmaNetworkGraph";

function zoomGraph(cy: Core, baseZoom: number, percent: number) {
  cy.zoom({
    level: baseZoom * 2 ** ((percent - 50) / 12.5),
    renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
  });
}

export function NetworkGraph({
  edges,
  nodes,
  onChangeZoomPercent,
  onSelectNode,
  selectedNodeId,
  theme,
  zoomPercent,
}: SigmaNetworkGraphProps) {
  const { locale, m } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<{ cy: Core; baseZoom: number } | null>(null);
  const settingsRef = useRef({
    selectedNodeId,
    theme,
    zoomPercent,
    onChangeZoomPercent,
    onSelectNode,
  });

  useEffect(() => {
    settingsRef.current = {
      selectedNodeId,
      theme,
      zoomPercent,
      onChangeZoomPercent,
      onSelectNode,
    };
  }, [selectedNodeId, theme, zoomPercent, onChangeZoomPercent, onSelectNode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const settings = settingsRef.current;
    const cy = cytoscape({
      container,
      elements: toCytoscapeElements(
        nodes,
        edges,
        settings.selectedNodeId,
        locale,
      ),
      layout: graphLayout,
      style: getGraphStyles(settings.theme),
      autoungrabify: true,
      wheelSensitivity: 0.18,
    });
    const baseZoom = cy.zoom();
    cy.minZoom(baseZoom / 16);
    cy.maxZoom(baseZoom * 16);
    zoomGraph(cy, baseZoom, settings.zoomPercent);
    if (settings.selectedNodeId) {
      cy.getElementById(settings.selectedNodeId).addClass("selected");
    }

    cy.on("tap", "node", (event) => {
      const id = event.target.id();
      const { selectedNodeId, onSelectNode } = settingsRef.current;
      onSelectNode(id === selectedNodeId ? null : id);
    });
    cy.on("tap", (event) => {
      if (event.target === cy) settingsRef.current.onSelectNode(null);
    });
    cy.on("mouseover", "node", (event) => {
      container.style.cursor = "pointer";
      event.target.closedNeighborhood().addClass("hover-neighborhood");
    });
    cy.on("mouseout", "node", (event) => {
      container.style.cursor = "";
      event.target.closedNeighborhood().removeClass("hover-neighborhood");
    });
    cy.on("zoom", () => {
      settingsRef.current.onChangeZoomPercent(
        Math.round(50 + Math.log2(cy.zoom() / baseZoom) * 12.5),
      );
    });
    rendererRef.current = { cy, baseZoom };

    return () => {
      rendererRef.current = null;
      container.style.cursor = "";
      cy.destroy();
    };
  }, [edges, locale, nodes]);

  useEffect(() => {
    rendererRef.current?.cy.style(getGraphStyles(theme));
  }, [theme]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const { cy, baseZoom } = renderer;
    const currentPercent = Math.round(
      50 + Math.log2(cy.zoom() / baseZoom) * 12.5,
    );
    if (currentPercent !== zoomPercent) zoomGraph(cy, baseZoom, zoomPercent);
  }, [zoomPercent]);

  return (
    <section
      ref={containerRef}
      className="h-full w-full"
      aria-label={m.graph.canvas}
    />
  );
}
