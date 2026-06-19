import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkSummary } from "../types";

type MetricsSummaryProps = {
  summary: NetworkSummary;
  theme: GraphTheme;
};

function formatMetric(label: string, value: number) {
  if (label === "Density") {
    return value.toExponential(2);
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function MetricsSummary({ summary, theme }: MetricsSummaryProps) {
  const isDark = theme === "dark";
  const items = [
    ["Node", summary.node_count],
    ["Edge", summary.edge_count],
    ["Investor", summary.investor_count],
    ["Company", summary.company_count],
    ["Density", summary.density],
  ] as const;

  return (
    <section className="grid grid-cols-2 gap-2 xl:grid-cols-5">
      {items.map(([label, value]) => (
        <div
          className={`min-w-0 rounded-md border p-3 shadow-md backdrop-blur-xl ${
            isDark
              ? "border-stone-700/70 bg-stone-950/76 text-stone-100 shadow-stone-950/25"
              : "border-stone-300/80 bg-stone-50/88 text-stone-900 shadow-stone-300/30"
          }`}
          key={label}
        >
          <p
            className={
              isDark ? "text-stone-400 text-xs" : "text-stone-500 text-xs"
            }
          >
            {label}
          </p>
          <p className="mt-1 truncate font-semibold text-base tabular-nums">
            {formatMetric(label, value)}
          </p>
        </div>
      ))}
    </section>
  );
}
