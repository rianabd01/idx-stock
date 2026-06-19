"use client";

import cytoscape, { type Core } from "cytoscape";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { toCytoscapeElements } from "../helpers/cytoscapeElements";
import { graphLayout } from "../helpers/graphLayout";
import { type GraphTheme, getGraphStyles } from "../helpers/graphStyles";
import type { NetworkEdge, NetworkNode } from "../types";

type NetworkGraphProps = {
  edges: NetworkEdge[];
  nodes: NetworkNode[];
  selectedNodeId: string | null;
  theme: GraphTheme;
  onSelectNode: (nodeId: string | null) => void;
};

function getLargestComponentNodeIds(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
) {
  const adjacency = new Map(nodes.map((node) => [node.id, new Set<string>()]));

  for (const edge of edges) {
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }

  const visited = new Set<string>();
  let largestComponent: string[] = [];

  for (const node of nodes) {
    if (visited.has(node.id)) {
      continue;
    }

    const component: string[] = [];
    const queue = [node.id];
    visited.add(node.id);

    while (queue.length > 0) {
      const currentNodeId = queue.shift();

      if (!currentNodeId) {
        continue;
      }

      component.push(currentNodeId);

      for (const neighborId of adjacency.get(currentNodeId) ?? []) {
        if (!visited.has(neighborId)) {
          visited.add(neighborId);
          queue.push(neighborId);
        }
      }
    }

    if (component.length > largestComponent.length) {
      largestComponent = component;
    }
  }

  return largestComponent;
}

export function NetworkGraph({
  edges,
  nodes,
  onSelectNode,
  selectedNodeId,
  theme,
}: NetworkGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const selectedNodeIdRef = useRef<string | null>(null);
  const originalPositions = useMemo(
    () => new Map(nodes.map((node) => [node.id, node.position])),
    [nodes],
  );
  const largestComponentNodeIds = useMemo(
    () => getLargestComponentNodeIds(nodes, edges),
    [edges, nodes],
  );

  const getLargestComponentElements = useCallback(
    (cy: Core) => {
      let componentNodes = cy.collection();

      for (const nodeId of largestComponentNodeIds) {
        componentNodes = componentNodes.union(cy.getElementById(nodeId));
      }

      return componentNodes.closedNeighborhood();
    },
    [largestComponentNodeIds],
  );

  const showDefaultComponent = useCallback(
    (cy: Core) => {
      const componentElements = getLargestComponentElements(cy);

      cy.batch(() => {
        cy.elements().style("display", "none");
        componentElements.removeStyle("display");
      });

      return componentElements;
    },
    [getLargestComponentElements],
  );

  const focusDefaultView = useCallback(
    (cy: Core, duration = 0) => {
      const componentElements = showDefaultComponent(cy);

      if (duration > 0) {
        cy.animate(
          {
            fit: {
              eles: componentElements,
              padding: 96,
            },
          },
          { duration },
        );
        return;
      }

      cy.fit(componentElements, 96);
    },
    [showDefaultComponent],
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
      maxZoom: 4,
      minZoom: 0.03,
      style: getGraphStyles("dark"),
      wheelSensitivity: 0.18,
    });

    cy.ready(() => {
      focusDefaultView(cy);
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
  }, [edges, focusDefaultView, nodes, onSelectNode]);

  useEffect(() => {
    cyRef.current?.style(getGraphStyles(theme));
  }, [theme]);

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
      focusDefaultView(cy, 350);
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
          padding: 96,
        },
      },
      {
        duration: 450,
      },
    );
  }, [focusDefaultView, originalPositions, selectedNodeId]);

  return <div ref={containerRef} className="h-full w-full" />;
}
