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
  relationshipDepth: number;
  selectedNodeId: string | null;
  theme: GraphTheme;
  onSelectNode: (nodeId: string | null) => void;
};

function buildAdjacency(nodes: NetworkNode[], edges: NetworkEdge[]) {
  const adjacency = new Map(nodes.map((node) => [node.id, new Set<string>()]));

  for (const edge of edges) {
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }

  return adjacency;
}

function getConnectedComponentNodeIds(
  startNodeId: string,
  adjacency: Map<string, Set<string>>,
) {
  const component: string[] = [];
  const queue = [startNodeId];
  const visited = new Set([startNodeId]);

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

  return component;
}

function getDepthLimitedNodeIds(
  startNodeId: string,
  adjacency: Map<string, Set<string>>,
  maxDepth: number,
) {
  const result: string[] = [];
  const queue = [{ depth: 0, nodeId: startNodeId }];
  const visited = new Set([startNodeId]);

  while (queue.length > 0) {
    const current = queue.shift();

    if (!current) {
      continue;
    }

    result.push(current.nodeId);

    if (current.depth >= maxDepth) {
      continue;
    }

    for (const neighborId of adjacency.get(current.nodeId) ?? []) {
      if (!visited.has(neighborId)) {
        visited.add(neighborId);
        queue.push({ depth: current.depth + 1, nodeId: neighborId });
      }
    }
  }

  return result;
}

function getLargestComponentNodeIds(
  nodes: NetworkNode[],
  adjacency: Map<string, Set<string>>,
) {
  const visited = new Set<string>();
  let largestComponent: string[] = [];

  for (const node of nodes) {
    if (visited.has(node.id)) {
      continue;
    }

    const component = getConnectedComponentNodeIds(node.id, adjacency);

    for (const nodeId of component) {
      visited.add(nodeId);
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
  relationshipDepth,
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
  const adjacency = useMemo(() => buildAdjacency(nodes, edges), [edges, nodes]);
  const largestComponentNodeIds = useMemo(
    () => getLargestComponentNodeIds(nodes, adjacency),
    [adjacency, nodes],
  );

  const getComponentElements = useCallback(
    (cy: Core, componentNodeIds: string[]) => {
      let componentNodes = cy.collection();

      for (const nodeId of componentNodeIds) {
        componentNodes = componentNodes.union(cy.getElementById(nodeId));
      }

      return componentNodes.union(componentNodes.edgesWith(componentNodes));
    },
    [],
  );

  const getLargestComponentElements = useCallback(
    (cy: Core) => getComponentElements(cy, largestComponentNodeIds),
    [getComponentElements, largestComponentNodeIds],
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
    const componentNodeIds = getDepthLimitedNodeIds(
      selectedNodeId,
      adjacency,
      relationshipDepth,
    );
    const componentElements = getComponentElements(cy, componentNodeIds);
    const componentNodes = componentElements.nodes();

    cy.batch(() => {
      cy.elements().not(componentElements).style("display", "none");
      componentElements.removeStyle("display");
      selected.addClass("selected");

      if (componentNodes.length <= 120) {
        const sortedNodes = componentNodes
          .filter((node) => node.id() !== selectedNodeId)
          .sort((first, second) => first.id().localeCompare(second.id()));
        const radius = Math.max(320, Math.min(1400, sortedNodes.length * 22));

        selected.position({ x: 0, y: 0 });
        sortedNodes.forEach((node, index) => {
          const angle = (2 * Math.PI * index) / Math.max(sortedNodes.length, 1);
          node.position({
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius,
          });
        });
      }
    });

    cy.animate(
      {
        fit: {
          eles: componentElements,
          padding: 96,
        },
      },
      {
        duration: 450,
      },
    );
  }, [
    adjacency,
    focusDefaultView,
    getComponentElements,
    originalPositions,
    relationshipDepth,
    selectedNodeId,
  ]);

  return <div ref={containerRef} className="h-full w-full" />;
}
