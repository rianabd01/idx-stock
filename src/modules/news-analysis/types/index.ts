export type SentimentType = "bullish" | "bearish" | "neutral";

export type ImpactedTicker = {
  ticker: string;
  name: string;
  sector?: string;
  subsector?: string;
  sentiment: SentimentType;
  confidence?: number;
  impactReason: string;
  source?: string;
  hasNetworkNode?: boolean;
};

export type NewsArticle = {
  id: string;
  title: string;
  summary: string;
  content: string;
  source: string;
  url?: string;
  sourceUrl?: string;
  publishedAt: string;
  relevance?: "relevant" | "not_relevant" | "pending" | string;
  analysisReasoning?: string;
  overallSentiment: SentimentType;
  impactedTickers: ImpactedTicker[];
};

export type DatePresetType = "all" | "today" | "7d" | "30d" | "custom";

export type RelevanceFilterType = "relevant" | "all";

export type NewsFilterState = {
  query: string;
  sentiment: SentimentType | "all";
  sector: string;
  relevance: RelevanceFilterType;
  selectedTicker: string | null;
  datePreset: DatePresetType;
  dateFrom: string | null;
  dateTo: string | null;
};
