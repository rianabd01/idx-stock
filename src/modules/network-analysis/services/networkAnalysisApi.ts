import type { NetworkGraphResponse, NetworkNode } from "../types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8001";
const SOURCE_TRACKING_TTL_MS = 10 * 60 * 1000;

export async function getNetworkGraph(): Promise<NetworkGraphResponse> {
  const response = await fetch(`${API_BASE_URL}/network-analysis`);

  if (!response.ok) {
    throw new Error("Failed to load network graph.");
  }

  return response.json();
}

export async function searchNetworkNodes(
  query: string,
): Promise<NetworkNode[]> {
  const response = await fetch(
    `${API_BASE_URL}/network-analysis/search?q=${encodeURIComponent(query)}`,
  );

  if (!response.ok) {
    throw new Error("Failed to search network nodes.");
  }

  return response.json();
}

export async function trackSourceVisit(
  source: string,
  path: string,
): Promise<void> {
  const visitorIdKey = "idx-stock:visitor-id";
  const trackedKey = `idx-stock:tracked-source:${source}`;
  let visitorId = window.localStorage.getItem(visitorIdKey);

  if (!visitorId) {
    visitorId = window.crypto.randomUUID();
    window.localStorage.setItem(visitorIdKey, visitorId);
  }

  const trackedAt = Number(window.localStorage.getItem(trackedKey));
  if (trackedAt && Date.now() - trackedAt < SOURCE_TRACKING_TTL_MS) {
    return;
  }

  const response = await fetch(`${API_BASE_URL}/analytics/source`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, visitor_id: visitorId, path }),
  });

  if (response.ok) {
    window.localStorage.setItem(trackedKey, String(Date.now()));
  }
}

export async function getNetworkSubgraph(
  nodeId: string,
  depth: number,
): Promise<NetworkGraphResponse> {
  const response = await fetch(
    `${API_BASE_URL}/network-analysis/nodes/${encodeURIComponent(nodeId)}?depth=${depth}`,
  );

  if (!response.ok) {
    throw new Error("Failed to load network subgraph.");
  }

  return response.json();
}
