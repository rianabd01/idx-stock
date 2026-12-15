import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
} from "d3-force";
import Graph from "graphology";
import louvain from "graphology-communities-louvain";
import type { NetworkEdge, NetworkNode } from "../types";

const FULL_TURN = 2 * Math.PI;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const RADIAL_LAYOUT_NODE_LIMIT = 80;

type LayoutNode = {
  id: string;
  x: number;
  y: number;
  radius: number;
  anchorX: number;
  anchorY: number;
  community: number;
};

type Community = {
  id: number;
  x: number;
  y: number;
  radius: number;
  members: NetworkNode[];
};

export function networkNodeRadius(
  degree: number,
  mode: "overview" | "focused" | "selected" = "overview",
) {
  if (mode === "selected") return 12;
  if (mode === "focused") return Math.min(10.5, 5.5 + Math.sqrt(degree) * 0.65);
  return Math.min(11, 1.8 + Math.sqrt(degree) * 0.8);
}

function layoutByDistance(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  distances: ReadonlyMap<string, number>,
) {
  const layers: NetworkNode[][] = [];
  const parents = new Map<string, { id: string; percentage: number }>();
  const angles = new Map<string, number>();

  for (const node of nodes) {
    const distance = distances.get(node.id) ?? 0;
    layers[distance] ??= [];
    layers[distance].push(node);
  }

  // Keep each outer ring ordered by its strongest ties to the preceding ring.
  for (const { source, target, data } of edges) {
    const sourceDepth = distances.get(source);
    const targetDepth = distances.get(target);
    if (sourceDepth === undefined || targetDepth === undefined) continue;
    if (Math.abs(sourceDepth - targetDepth) !== 1) continue;

    const [parent, child] =
      sourceDepth < targetDepth ? [source, target] : [target, source];
    const current = parents.get(child);
    if (
      !current ||
      data.percentage > current.percentage ||
      (data.percentage === current.percentage && parent < current.id)
    ) {
      parents.set(child, { id: parent, percentage: data.percentage });
    }
  }

  let radius = 0;
  return layers.flatMap((layer, distance) => {
    if (distance === 0) {
      return layer.map((node) => ({ ...node, position: { x: 0, y: 0 } }));
    }

    const spacing =
      2 *
        Math.max(
          ...layer.map((node) =>
            networkNodeRadius(node.metrics.degree, "focused"),
          ),
        ) +
      14;
    radius = Math.max(
      radius + 76,
      spacing / (2 * Math.sin(Math.PI / Math.max(layer.length, 2))),
    );
    const step = FULL_TURN / layer.length;
    const parentAngle = (node: NetworkNode) =>
      angles.get(parents.get(node.id)?.id ?? "");
    layer.sort((a, b) => (parentAngle(a) ?? 0) - (parentAngle(b) ?? 0));

    // Rotate evenly spaced slots toward their parents without changing the node gaps.
    let alignmentX = 0;
    let alignmentY = 0;
    for (const [index, node] of layer.entries()) {
      const angle = parentAngle(node);
      if (angle === undefined) continue;
      const offset = angle - index * step;
      alignmentX += Math.cos(offset);
      alignmentY += Math.sin(offset);
    }
    const rotation =
      Math.hypot(alignmentX, alignmentY) > 1e-6
        ? Math.atan2(alignmentY, alignmentX)
        : -Math.PI / 2;
    return layer.map((node, index) => {
      const angle = rotation + index * step;
      angles.set(node.id, angle);
      return {
        ...node,
        position: { x: radius * Math.cos(angle), y: radius * Math.sin(angle) },
      };
    });
  });
}

export function positionNetworkNodes(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  distances: ReadonlyMap<string, number>,
): NetworkNode[] {
  if (nodes.length === 0) return nodes;

  const orderedNodes = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  if (distances.size && nodes.length <= RADIAL_LAYOUT_NODE_LIMIT) {
    return layoutByDistance(orderedNodes, edges, distances);
  }
  if (nodes.length === 1) return nodes;

  // Membership uses undirected topology. Ownership arrows keep their original direction.
  const graph = new Graph({ type: "undirected", multi: true });
  for (const node of orderedNodes) graph.addNode(node.id);
  const links = edges.filter(
    ({ source, target }) =>
      source !== target && graph.hasNode(source) && graph.hasNode(target),
  );
  for (const { source, target } of links) graph.addEdge(source, target);
  const membership = louvain(graph, { randomWalk: false });
  const groups = new Map<number, Community>();
  for (const node of orderedNodes) {
    const id = membership[node.id];
    const group = groups.get(id);
    if (group) {
      group.members.push(node);
    } else {
      groups.set(id, { id, members: [node], x: 0, y: 0, radius: 0 });
    }
  }

  // Lay out the communities first, then resolve individual nodes around those centers.
  const communities = [...groups.values()].sort(
    (a, b) => b.members.length - a.members.length || a.id - b.id,
  );
  for (const [index, group] of communities.entries()) {
    group.radius =
      (distances.size ? 26 : 22) * Math.sqrt(group.members.length) + 10;
    const radius = 62 * Math.sqrt(index);
    group.x = radius * Math.cos(index * GOLDEN_ANGLE);
    group.y = radius * Math.sin(index * GOLDEN_ANGLE);
  }

  const groupLinks = new Map<string, SimulationLinkDatum<Community>>();
  for (const { source, target } of links) {
    const a = membership[source];
    const b = membership[target];
    if (a === b) continue;
    const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
    groupLinks.set(key, { source: a, target: b });
  }
  forceSimulation(communities)
    .stop()
    .force(
      "links",
      forceLink<Community, SimulationLinkDatum<Community>>([
        ...groupLinks.values(),
      ])
        .id((group) => group.id)
        .distance(
          (link) =>
            (link.source as Community).radius +
            (link.target as Community).radius +
            26,
        )
        .strength(0.16),
    )
    .force(
      "spacing",
      forceCollide<Community>((group) => group.radius + 10).iterations(3),
    )
    .force("x", forceX(0).strength(0.035))
    .force("y", forceY(0).strength(0.035))
    .tick(130);

  const layoutNodes: LayoutNode[] = communities.flatMap((group) =>
    group.members
      .sort(
        (a, b) =>
          b.metrics.degree - a.metrics.degree || a.id.localeCompare(b.id),
      )
      .map((node, index) => {
        const radius = 15 * Math.sqrt(index);
        return {
          id: node.id,
          x: group.x + radius * Math.cos(index * GOLDEN_ANGLE),
          y: group.y + radius * Math.sin(index * GOLDEN_ANGLE),
          radius: networkNodeRadius(
            node.metrics.degree,
            distances.get(node.id) === 0
              ? "selected"
              : distances.size
                ? "focused"
                : "overview",
          ),
          anchorX: group.x,
          anchorY: group.y,
          community: group.id,
        };
      }),
  );

  const layoutById = new Map(layoutNodes.map((node) => [node.id, node]));
  const layoutLinks = links.map(({ source, target }) => ({
    source: layoutById.get(source) as LayoutNode,
    target: layoutById.get(target) as LayoutNode,
  }));
  forceSimulation(layoutNodes)
    .stop()
    .force(
      "links",
      forceLink(layoutLinks)
        .distance(({ source, target }) => source.radius + target.radius + 22)
        .strength(({ source, target }) =>
          source.community === target.community ? 0.19 : 0.015,
        ),
    )
    .force("charge", forceManyBody().strength(-32).distanceMax(135))
    .force(
      "spacing",
      forceCollide<LayoutNode>((node) => node.radius + 7).iterations(3),
    )
    .force("x", forceX<LayoutNode>((node) => node.anchorX).strength(0.16))
    .force("y", forceY<LayoutNode>((node) => node.anchorY).strength(0.16))
    .tick(nodes.length > 1500 ? 85 : 135);

  return nodes.map((node) => {
    const position = layoutById.get(node.id);
    return position
      ? { ...node, position: { x: position.x, y: position.y } }
      : node;
  });
}
