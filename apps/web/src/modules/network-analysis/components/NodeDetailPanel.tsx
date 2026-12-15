"use client";

import {
  Building2,
  ChevronDown,
  ChevronUp,
  Globe2,
  Percent,
  Tag,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { formatMessage } from "@/i18n/messages";
import { formatLocales } from "@/lib/locales";
import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkEdge, NetworkNode } from "../types";

type NodeDetailPanelProps = {
  node: NetworkNode | null;
  nodes: NetworkNode[];
  relationships: NetworkEdge[];
  theme: GraphTheme;
  onClose?: () => void;
};

function getNodeInfo(nodes: NetworkNode[], nodeId: string) {
  const target = nodes.find((item) => item.id === nodeId);
  if (!target) {
    return {
      title: nodeId,
      ticker: null,
      type: "investor" as const,
    };
  }

  if (target.type === "company") {
    const compName = target.data?.company_name
      ? String(target.data.company_name)
      : null;
    return {
      title: compName || target.label,
      ticker: target.label,
      type: "company" as const,
    };
  }

  return {
    title: target.label,
    ticker: null,
    type: "investor" as const,
  };
}

export function NodeDetailPanel({
  node,
  nodes,
  relationships,
  theme,
  onClose = () => {},
}: NodeDetailPanelProps) {
  const { locale, m } = useI18n();
  const numbers = new Intl.NumberFormat(formatLocales[locale]);
  const percent = new Intl.NumberFormat(formatLocales[locale], {
    style: "percent",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
  const isDark = theme === "dark";
  const [isMinimized, setIsMinimized] = useState(false);

  if (!node) {
    return null;
  }

  const isCompany = node.type === "company";
  const companyFullName = node.data?.company_name
    ? String(node.data.company_name)
    : null;
  const investorClassification = node.data?.investor_classification
    ? String(node.data.investor_classification)
    : null;
  const domicile = node.data?.domicile ? String(node.data.domicile) : null;
  const localForeign =
    node.data?.local_foreign === "L"
      ? m.graph.domestic
      : node.data?.local_foreign === "F"
        ? m.graph.foreign
        : null;

  const panelBg = isDark
    ? "border-stone-800 bg-stone-950/95 text-stone-100 shadow-2xl backdrop-blur-md"
    : "border-stone-200 bg-white/95 text-stone-900 shadow-2xl backdrop-blur-md";

  const subTextColor = isDark ? "text-stone-400" : "text-stone-500";
  const itemBg = isDark
    ? "border-stone-800/80 bg-stone-900/60"
    : "border-stone-200 bg-stone-50";

  // 1. Minimized State: Sleek floating summary pill
  if (isMinimized) {
    return (
      <div
        className={`flex items-center justify-between gap-2.5 rounded-lg border p-2.5 transition-all shadow-2xl ${panelBg}`}
      >
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="flex items-center gap-2 truncate text-left cursor-pointer hover:opacity-90 flex-1 min-w-0"
          title={m.graph.openDetails}
        >
          <div
            className={`flex h-6 w-6 items-center justify-center rounded shrink-0 ${
              isCompany
                ? isDark
                  ? "bg-red-950/80 text-red-400 border border-red-500/30"
                  : "bg-red-100 text-red-900 border border-red-300"
                : isDark
                  ? "bg-stone-800 text-stone-300 border border-stone-700"
                  : "bg-stone-100 text-stone-700 border border-stone-300"
            }`}
          >
            {isCompany ? (
              <Building2 className="h-3.5 w-3.5" />
            ) : (
              <Users className="h-3.5 w-3.5" />
            )}
          </div>

          <div className="flex items-center gap-1.5 truncate">
            <span className="font-bold text-xs  shrink-0">
              {isCompany ? `$${node.label}` : node.label}
            </span>
            {companyFullName && (
              <span className="text-xs truncate font-medium hidden sm:inline text-stone-300">
                • {companyFullName}
              </span>
            )}
            <span className={`text-[10px] shrink-0 ${subTextColor}`}>
              {formatMessage(m.graph.relationsCount, {
                count: numbers.format(relationships.length),
              })}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            title={m.graph.expandDetails}
            className={`p-1 rounded transition-colors cursor-pointer ${
              isDark
                ? "hover:bg-stone-900 text-stone-300"
                : "hover:bg-stone-100 text-stone-700"
            }`}
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title={m.graph.cancelSelection}
            className={`p-1 rounded transition-colors cursor-pointer ${
              isDark
                ? "hover:bg-stone-900 text-stone-400 hover:text-stone-100"
                : "hover:bg-stone-100 text-stone-500 hover:text-stone-900"
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // 2. Full Expanded Detail Card
  return (
    <aside
      className={`flex max-h-[65vh] w-full flex-col rounded-lg border p-4 transition-all shadow-2xl ${panelBg}`}
    >
      {/* Header with Full Company Name, Ticker, Minimize & Close Buttons */}
      <div className="flex items-start justify-between gap-3 border-b border-inherit pb-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded shrink-0 mt-0.5 ${
              isCompany
                ? isDark
                  ? "bg-red-950/80 text-red-400 border border-red-500/30"
                  : "bg-red-100 text-red-900 border border-red-300"
                : isDark
                  ? "bg-stone-800 text-stone-300 border border-stone-700"
                  : "bg-stone-100 text-stone-700 border border-stone-300"
            }`}
          >
            {isCompany ? (
              <Building2 className="h-4 w-4" />
            ) : (
              <Users className="h-4 w-4" />
            )}
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[10px] uppercase font-bold`}>
                {isCompany ? node.label : m.common.investor}
              </span>

              {localForeign && (
                <span className={`text-[10px] ${subTextColor}`}>
                  • {localForeign}
                </span>
              )}
            </div>

            {/* Full Name */}
            <h2 className="mt-1 font-bold text-sm leading-tight text-stone-100 dark:text-stone-100 text-stone-900 break-words">
              {isCompany ? companyFullName || node.label : node.label}
            </h2>

            {/* Extra Metadata (Classification & Domicile) */}
            {(investorClassification || domicile) && (
              <div className="mt-1 flex items-center gap-2 text-[11px] text-stone-400">
                {investorClassification && (
                  <span className="flex items-center gap-1">
                    <Tag className="h-3 w-3" />
                    {investorClassification}
                  </span>
                )}
                {domicile && (
                  <span className="flex items-center gap-1">
                    <Globe2 className="h-3 w-3" />
                    {domicile}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Action Controls: Minimize & Close */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            title={m.graph.collapseDetails}
            aria-label={m.graph.collapseDetails}
            className={`p-1 transition-colors cursor-pointer rounded ${
              isDark
                ? "text-stone-400 hover:text-stone-100 hover:bg-stone-900"
                : "text-stone-500 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title={m.graph.cancelSelection}
            aria-label={m.graph.closeDetails}
            className={`p-1 transition-colors cursor-pointer rounded ${
              isDark
                ? "text-stone-400 hover:text-stone-100 hover:bg-stone-900"
                : "text-stone-500 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Direct Relationships List with Full Details */}
      <div className="flex flex-col mt-3 overflow-hidden">
        <div className="flex items-center justify-between text-xs mb-2">
          <span
            className={`font-semibold uppercase text-[10px] ${subTextColor}`}
          >
            {formatMessage(m.graph.holdingsTitle, {
              count: numbers.format(relationships.length),
            })}
          </span>
        </div>

        <div className="flex flex-col gap-2 overflow-y-auto max-h-[42vh] pr-1">
          {relationships.length > 0 ? (
            relationships.map((rel) => {
              const isOutgoing = rel.source === node.id;
              const otherNodeId = isOutgoing ? rel.target : rel.source;
              const otherInfo = getNodeInfo(nodes, otherNodeId);

              return (
                <div
                  key={rel.id}
                  className={`flex flex-col gap-1 rounded border p-2.5 text-xs transition-colors ${itemBg}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className={`text-[10px] font-bold ${subTextColor}`}>
                        {isOutgoing ? m.graph.owns : m.graph.ownedBy}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {otherInfo.ticker && (
                          <span className="font-bold">
                            {otherInfo.ticker} •
                          </span>
                        )}
                        <span className="font-semibold text-xs ">
                          {otherInfo.title}
                        </span>
                      </div>
                    </div>

                    <span className="flex items-center gap-0.5 font-bold text-xs text-red-500 shrink-0 mt-0.5">
                      <Percent className="h-3 w-3" />
                      {percent.format(rel.data.percentage / 100)}
                    </span>
                  </div>

                  {rel.data.total_shares > 0 && (
                    <div className={`text-[10px] ${subTextColor} pt-0.5`}>
                      {formatMessage(m.graph.shares, {
                        count: numbers.format(rel.data.total_shares),
                      })}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <p className={`text-xs py-4 text-center ${subTextColor}`}>
              {m.graph.noRelations}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
