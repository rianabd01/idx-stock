import type {
  NetworkFetchProgress,
  NetworkGraphResponse,
  NetworkNode,
} from "../types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/backend-api";
const SOURCE_TRACKING_TTL_MS = 10 * 60 * 1000;

function getAuthHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchWithProgress<T>(
  url: string,
  onProgress?: (progress: NetworkFetchProgress) => void,
  token?: string,
): Promise<T> {
  const headers = getAuthHeaders(token);
  const response = await fetch(url, {
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch from ${url}. Status: ${response.status}`);
  }

  const contentLengthHeader =
    response.headers.get("x-payload-bytes") ||
    response.headers.get("x-content-length") ||
    response.headers.get("content-length");
  const totalBytes = contentLengthHeader
    ? Number.parseInt(contentLengthHeader, 10)
    : null;
  let receivedBytes = 0;

  // Initial progress update
  onProgress?.({
    receivedBytes: 0,
    totalBytes,
    percent: 0,
    stage: "downloading",
  });

  if (!response.body) {
    const json = await response.json();
    onProgress?.({
      receivedBytes: totalBytes ?? 0,
      totalBytes,
      percent: 100,
      stage: "processing",
    });
    return json as T;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let lastReportTime = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    if (value) {
      chunks.push(value);
      receivedBytes += value.length;
      let percent: number;
      if (totalBytes && totalBytes > 0) {
        percent = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
      } else {
        // Fallback for Cloudflare / chunked streams where Content-Length is omitted:
        // Provides smooth dynamic progressive percentage based on received chunks
        const estimatedBase = 650000;
        percent = Math.min(
          95,
          Math.max(
            8,
            Math.round(95 * (1 - Math.exp(-receivedBytes / estimatedBase))),
          ),
        );
      }

      const now = performance.now();
      // Yield to browser event loop so React gets to paint intermediate progress
      if (now - lastReportTime >= 16) {
        lastReportTime = now;
        onProgress?.({
          receivedBytes,
          totalBytes,
          percent,
          stage: "downloading",
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  // Finished downloading stream, entering JSON parse & topology processing stage
  onProgress?.({
    receivedBytes,
    totalBytes: totalBytes ?? receivedBytes,
    percent: 100,
    stage: "processing",
  });

  // Brief yield so the UI paints the 100% / processing transition before CPU-heavy parsing & layout
  await new Promise((resolve) => setTimeout(resolve, 80));

  const allChunks = new Uint8Array(receivedBytes);
  let position = 0;
  for (const chunk of chunks) {
    allChunks.set(chunk, position);
    position += chunk.length;
  }

  const text = new TextDecoder("utf-8").decode(allChunks);
  return JSON.parse(text) as T;
}

export async function getNetworkGraph(
  onProgress?: (progress: NetworkFetchProgress) => void,
  token?: string,
): Promise<NetworkGraphResponse> {
  return fetchWithProgress<NetworkGraphResponse>(
    `${API_BASE_URL}/network-analysis`,
    onProgress,
    token,
  );
}

export async function searchNetworkNodes(
  query: string,
  token?: string,
  signal?: AbortSignal,
): Promise<NetworkNode[]> {
  const headers = getAuthHeaders(token);
  const response = await fetch(
    `${API_BASE_URL}/network-analysis/search?q=${encodeURIComponent(query)}`,
    {
      headers,
      credentials: "include",
      signal,
    },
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
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      source,
      path,
      visitor_id: visitorId,
    }),
  });

  if (!response.ok) {
    throw new Error("Failed to track source visit.");
  }

  window.localStorage.setItem(trackedKey, String(Date.now()));
}

export async function getNetworkSubgraph(
  nodeId: string,
  depth = 1,
  onProgress?: (progress: NetworkFetchProgress) => void,
  token?: string,
): Promise<NetworkGraphResponse> {
  return fetchWithProgress<NetworkGraphResponse>(
    `${API_BASE_URL}/network-analysis/nodes/${encodeURIComponent(
      nodeId,
    )}?depth=${depth}`,
    onProgress,
    token,
  );
}
