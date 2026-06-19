"use client";

import cytoscape, { type Core } from "cytoscape";
import { useEffect, useMemo, useRef } from "react";
import { graphLayout, graphStyles, toCytoscapeElements } from "../helpers";
import type { NetworkEdge, NetworkNode } from "../types";

type NetworkGraphProps = {
  edges: NetworkEdge[];
  nodes: NetworkNode[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
};

export function NetworkGraph({
  edges,
  nodes,
  onSelectNode,
  selectedNodeId,
}: NetworkGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const selectedNodeIdRef = useRef<string | null>(null);
  const originalPositions = useMemo(
    () => new Map(nodes.map((node) => [node.id, node.position])),
    [nodes],
  );

  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const cy = cytoscape({
      container: containerRef.current,
      elements: toCytoscapeElements(nodes, edges),
      layout: graphLayout,
      style: graphStyles,
    });

    cy.on("tap", "node", (event) => {
      const nodeId = event.target.id();
      onSelectNode(nodeId === selectedNodeIdRef.current ? null : nodeId);
    });

    cy.on("tap", (event) => {
      if (event.target === cy) {
        onSelectNode(null);
      }
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [edges, nodes, onSelectNode]);

  useEffect(() => {
    const cy = cyRef.current;

    if (!cy) {
      return;
    }

    cy.elements().removeClass("selected faded").removeStyle("display");

    if (!selectedNodeId) {
      cy.batch(() => {
        for (const [nodeId, position] of originalPositions) {
          cy.getElementById(nodeId).position(position);
        }
      });
      cy.fit(cy.elements(), 48);
      return;
    }

    const selected = cy.getElementById(selectedNodeId);
    const neighborhood = selected.closedNeighborhood();
    const neighborNodes = selected
      .neighborhood("node")
      .sort((first, second) => first.id().localeCompare(second.id()));
    const radius = Math.max(260, Math.min(900, neighborNodes.length * 18));

    cy.batch(() => {
      cy.elements().not(neighborhood).style("display", "none");
      neighborhood.removeStyle("display");
      selected.position({ x: 0, y: 0 });
      selected.addClass("selected");

      neighborNodes.forEach((node, index) => {
        const angle = (2 * Math.PI * index) / Math.max(neighborNodes.length, 1);
        node.position({
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
        });
      });
    });

    cy.animate(
      {
        fit: {
          eles: neighborhood,
          padding: 80,
        },
      },
      {
        duration: 450,
      },
    );
  }, [originalPositions, selectedNodeId]);

  return (
    <div className="h-[640px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
