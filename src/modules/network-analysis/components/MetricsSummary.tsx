import type { NetworkSummary } from "../types";

type MetricsSummaryProps = {
  summary: NetworkSummary;
};

export function MetricsSummary({ summary }: MetricsSummaryProps) {
  const items = [
    ["Node", summary.node_count],
    ["Edge", summary.edge_count],
    ["Investor", summary.investor_count],
    ["Company", summary.company_count],
    ["Density", summary.density],
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {items.map(([label, value]) => (
        <div
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          key={label}
        >
          <p className="text-slate-500 text-sm">{label}</p>
          <p className="mt-2 font-semibold text-2xl text-slate-950">{value}</p>
        </div>
      ))}
    </section>
  );
}
