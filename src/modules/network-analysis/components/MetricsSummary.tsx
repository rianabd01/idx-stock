import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkSummary } from "../types";

type MetricsSummaryProps = {
  summary: NetworkSummary;
  theme: GraphTheme;
};

export function MetricsSummary({ summary, theme }: MetricsSummaryProps) {
  const isDark = theme === "dark";
  const items = [
    ["Node", summary.node_count],
    ["Edge", summary.edge_count],
    ["Investor", summary.investor_count],
    ["Company", summary.company_count],
    ["Density", summary.density],
  ];

  return (
    <section className="grid grid-cols-2 gap-2 xl:grid-cols-5">
      {items.map(([label, value]) => (
        <div
          className={`rounded-2xl border p-3 shadow-xl backdrop-blur-xl ${
            isDark
              ? "border-white/10 bg-slate-950/70 text-white shadow-black/30"
              : "border-slate-200 bg-white/85 text-slate-950 shadow-slate-200/70"
          }`}
          key={label}
        >
          <p
            className={
              isDark ? "text-slate-400 text-xs" : "text-slate-500 text-xs"
            }
          >
            {label}
          </p>
          <p className="mt-1 font-semibold text-lg">{value}</p>
        </div>
      ))}
    </section>
  );
}
