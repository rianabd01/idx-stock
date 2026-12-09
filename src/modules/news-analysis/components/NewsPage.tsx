"use client";

import { AlertCircle, ChevronDown, Loader2, RotateCcw } from "lucide-react";
import Link from "next/link";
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
    relevance: "relevant",
    selectedTicker: null,
    datePreset: "all",
    dateFrom: null,
    dateTo: null,
  });

  const {
    articles,
    sectors,
    total,
    hasMore,
    isLoading,
    isSearching,
    isLoadingMore,
    loadMore,
  } = useNewsFeed(filter);

  const [activeModal, setActiveModal] = useState<{
    ticker: ImpactedTicker;
    article: NewsArticle;
  } | null>(null);

  const handleResetFilter = () => {
    setFilter({
      query: "",
      sentiment: "all",
      sector: "all",
      relevance: "relevant",
      selectedTicker: null,
      datePreset: "all",
      dateFrom: null,
      dateTo: null,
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
      <header className="space-y-2">
        <h1 className="text-2xl leading-tight font-bold md:text-3xl">
          Berita Saham Indonesia dan Dampak Emiten
        </h1>
        <p
          className={`text-sm ${theme === "dark" ? "text-stone-300" : "text-stone-600"}`}
        >
          Klik kode saham di kartu berita untuk melihat alasan emiten itu
          dikaitkan dengan berita. Pelajari langkah selanjutnya di{" "}
          <Link className="underline underline-offset-4" href="/analisis-saham">
            panduan analisis saham
          </Link>
          .
        </p>
      </header>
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
          <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
            <Loader2
              className={`h-4 w-4 animate-spin ${
                theme === "dark" ? "text-stone-400" : "text-stone-500"
              }`}
            />
            <span
              className={`text-xs font-medium tracking-wide ${
                theme === "dark" ? "text-stone-400" : "text-stone-500"
              }`}
            >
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

            {/* Load More Button (Lihat Konten Lainnya) */}
            {hasMore && (
              <div className="flex flex-col items-center justify-center pt-6 pb-2">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className={`flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold rounded border transition-all cursor-pointer shadow-xs ${
                    theme === "dark"
                      ? "border-stone-800 bg-stone-900 text-stone-200 hover:border-stone-700 hover:bg-stone-850 hover:text-stone-100"
                      : "border-stone-300 bg-white text-stone-900 hover:border-stone-400 hover:bg-stone-50 hover:text-stone-950"
                  } ${isLoadingMore ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2
                        className={`h-3.5 w-3.5 animate-spin ${
                          theme === "dark" ? "text-stone-400" : "text-stone-600"
                        }`}
                      />
                      <span>Memuat konten...</span>
                    </>
                  ) : (
                    <>
                      <span>Lihat Konten Lainnya</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>

                <span
                  className={`mt-2 text-[11px] ${
                    theme === "dark" ? "text-stone-500" : "text-stone-400"
                  }`}
                >
                  Menampilkan {articles.length} dari {total} berita
                </span>
              </div>
            )}

            {!hasMore && articles.length > 0 && total > 0 && (
              <div className="flex items-center justify-center pt-6 pb-2">
                <span
                  className={`text-[11px] ${
                    theme === "dark" ? "text-stone-600" : "text-stone-400"
                  }`}
                >
                  Semua berita telah dimuat ({total} berita)
                </span>
              </div>
            )}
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
