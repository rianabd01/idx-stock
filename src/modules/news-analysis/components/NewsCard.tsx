"use client";

import { ExternalLink } from "lucide-react";
import type { ImpactedTicker, NewsArticle } from "../types";

interface NewsCardProps {
  article: NewsArticle;
  theme?: "dark" | "light";
  onSelectTicker: (ticker: ImpactedTicker, article: NewsArticle) => void;
}

function getDomainUrl(url?: string): string | undefined {
  if (!url) {
    return undefined;
  }
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}`;
  } catch {
    return url;
  }
}

export function NewsCard({
  article,
  theme = "dark",
  onSelectTicker,
}: NewsCardProps) {
  const isDark = theme === "dark";

  const metaColor = isDark ? "text-stone-400" : "text-stone-500";
  const sourceColor = isDark
    ? "text-stone-200 hover:text-red-400"
    : "text-stone-800 hover:text-red-700";
  const titleColor = isDark ? "text-stone-100" : "text-stone-950";
  const summaryColor = isDark ? "text-stone-300" : "text-stone-600";
  const dividerColor = isDark ? "border-stone-800/60" : "border-stone-200/90";

  const tickerStyle = isDark
    ? "text-stone-300 hover:font-bold hover:text-stone-100"
    : "text-stone-800 hover:font-bold hover:text-stone-950";

  const fullArticleUrl = article.url || article.sourceUrl;
  const domainUrl = getDomainUrl(fullArticleUrl);
  const sourceName = article.source || "Media";
  const hasTickers =
    article.impactedTickers && article.impactedTickers.length > 0;
  const isNotRelevant = !hasTickers && article.relevance === "not_relevant";

  return (
    <article
      className={`flex flex-col py-5 first:pt-1 border-b transition-colors ${dividerColor}`}
    >
      {/* Top Meta Line: Left source name linking to domain, Right icon linking to full article */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5 ${metaColor}`}
      >
        <div className="flex items-center gap-2">
          {domainUrl ? (
            <a
              href={domainUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`Kunjungi ${sourceName} (${domainUrl})`}
              className={`flex items-center gap-1 font-semibold transition-colors ${sourceColor}`}
            >
              <span>{sourceName}</span>
            </a>
          ) : (
            <span className="font-semibold text-stone-300 dark:text-stone-300 text-stone-800">
              {sourceName}
            </span>
          )}
          <span>•</span>
          <span>{article.publishedAt}</span>
        </div>

        {fullArticleUrl && (
          <a
            href={fullArticleUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Buka artikel sumber asli"
            aria-label="Buka artikel sumber asli"
            className={`flex items-center p-1 transition-colors ${
              isDark
                ? "text-stone-400 hover:text-stone-200"
                : "text-stone-500 hover:text-stone-900"
            }`}
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </div>

      {/* Headline */}
      <h2
        className={`text-base md:text-lg font-bold leading-snug tracking-tight ${titleColor}`}
      >
        {article.title}
      </h2>

      {/* Summary */}
      <p
        className={`mt-1.5 text-xs md:text-sm leading-relaxed ${summaryColor}`}
      >
        {article.summary}
      </p>

      {/* Inline Ticker Tags (Hover bold only, no bg change) */}
      {(hasTickers || isNotRelevant) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={`text-[11px] font-medium ${isDark ? "text-stone-500" : "text-stone-400"}`}
          >
            Saham terdampak:
          </span>
          {hasTickers ? (
            <div className="flex flex-wrap items-center gap-2">
              {article.impactedTickers.map((item: ImpactedTicker) => (
                <button
                  type="button"
                  key={item.ticker}
                  onClick={() => onSelectTicker(item, article)}
                  title={`Lihat analisis dampak ${item.ticker} (${item.name})`}
                  className={`text-xs font-semibold cursor-pointer transition-all duration-100 ${tickerStyle}`}
                >
                  ${item.ticker}
                </button>
              ))}
            </div>
          ) : (
            <span
              title={article.analysisReasoning || undefined}
              className={`text-xs font-medium ${isDark ? "text-stone-500" : "text-stone-400"}`}
            >
              -
            </span>
          )}
        </div>
      )}
    </article>
  );
}
