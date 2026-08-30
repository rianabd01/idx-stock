export type NetworkNodeType = "investor" | "company";

export type NetworkNode = {
  id: string;
  type: NetworkNodeType;
  label: string;
  data: Record<string, string | number | null>;
  metrics: {
    degree: number;
    in_degree: number;
    out_degree: number;
    pagerank: number;
  };
  position: {
    x: number;
    y: number;
  };
};

export type NetworkEdge = {
  id: string;
  source: string;
  target: string;
  type: "owns";
  data: {
    percentage: number;
    total_shares: number;
  };
};

export type PublicationVersion = {
  id: number;
  period_date: string;
  imported_at: string;
};

export type NetworkSummary = {
  node_count: number;
  edge_count: number;
  investor_count: number;
  company_count: number;
  density: number;
};

export type NetworkGraphResponse = {
  versions: PublicationVersion[];
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  summary: NetworkSummary;
};

export type NetworkFetchProgress = {
  receivedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  stage: "downloading" | "processing";
};
