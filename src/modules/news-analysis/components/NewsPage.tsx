"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useNewsFeed } from "../hooks/useNewsFeed";
import type { ImpactedTicker, NewsArticle, NewsFilterState } from "../types";
import { NewsCard } from "./NewsCard";
import { NewsFilterBar } from "./NewsFilterBar";
import { TickerImpactModal } from "./TickerImpactModal";

interface NewsPageProps {
  theme?: "dark" | "light";
  onInspectNetworkTicker?: (ticker: string) => void;
}

export function NewsPage({
  theme = "dark",
  onInspectNetworkTicker,
}: NewsPageProps) {
  const [filter, setFilter] = useState<NewsFilterState>({
    query: "",
    sentiment: "all",
    sector: "all",
    selectedTicker: null,
  });

  const { articles, sectors, total, isLoading, isSearching } =
    useNewsFeed(filter);

  const [activeModal, setActiveModal] = useState<{
    ticker: ImpactedTicker;
    article: NewsArticle;
  } | null>(null);

  const handleResetFilter = () => {
    setFilter({
      query: "",
      sentiment: "all",
      sector: "all",
      selectedTicker: null,
    });
  };

  const handleOpenTickerDetail = (
    ticker: ImpactedTicker,
    article: NewsArticle,
  ) => {
    setActiveModal({ ticker, article });
  };

  const handleCloseModal = () => {
    setActiveModal(null);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col px-4 sm:px-6 md:px-8 py-6 md:py-8 gap-6">
      {/* Search & Real Sector Filter */}
      <NewsFilterBar
        availableSectors={sectors}
        filter={filter}
        filteredCount={articles.length}
        onChangeFilter={setFilter}
        onResetFilter={handleResetFilter}
        theme={theme}
        totalArticlesCount={total}
      />

      {/* Editorial Stream of News */}
      <div className="flex flex-col">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <span className="text-xs font-semibold tracking-wide text-red-500">
              Memuat...
            </span>
          </div>
        ) : articles.length > 0 ? (
          <div className={`flex flex-col ${isSearching ? "opacity-60" : ""}`}>
            {articles.map((article) => (
              <NewsCard
                key={article.id}
                article={article}
                onSelectTicker={handleOpenTickerDetail}
                theme={theme}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-center">
            <AlertCircle className="h-6 w-6 text-stone-400" />
            <p
              className={`text-xs ${theme === "dark" ? "text-stone-400" : "text-stone-600"}`}
            >
              Tidak ada berita yang cocok dengan kriteria pencarian.
            </p>
            <button
              type="button"
              onClick={handleResetFilter}
              className={`mt-1 flex items-center gap-1 border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                theme === "dark"
                  ? "border-stone-800 bg-stone-900 text-stone-300 hover:border-red-400 hover:text-red-400"
                  : "border-stone-300 bg-stone-100 text-stone-800 hover:border-stone-400 hover:bg-stone-200"
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* Dialog Modal for Ticker Impact Explanation */}
      <TickerImpactModal
        article={activeModal?.article ?? null}
        isOpen={activeModal !== null}
        onClose={handleCloseModal}
        onInspectNetworkTicker={onInspectNetworkTicker}
        theme={theme}
        ticker={activeModal?.ticker ?? null}
      />
    </div>
  );
}
