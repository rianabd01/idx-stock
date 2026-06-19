import mockGraph from "@/mock/api/network-analysis-graph.json";
import type { NetworkGraphResponse } from "../types";

export async function getNetworkGraph(): Promise<NetworkGraphResponse> {
  return mockGraph as unknown as NetworkGraphResponse;
}
