import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkEdge, NetworkNode } from "../types";

type NodeDetailPanelProps = {
  node: NetworkNode | null;
  relationships: NetworkEdge[];
  theme: GraphTheme;
};

export function NodeDetailPanel({
  node,
  relationships,
  theme,
}: NodeDetailPanelProps) {
  const isDark = theme === "dark";
  const panelClass = isDark
    ? "border-white/10 bg-slate-950/75 text-white shadow-black/30 backdrop-blur-xl"
    : "border-slate-200 bg-white/85 text-slate-950 shadow-slate-200/70 backdrop-blur-xl";
  const mutedClass = isDark ? "text-slate-400" : "text-slate-500";
  const softClass = isDark
    ? "border-white/10 bg-white/10"
    : "border-slate-100 bg-slate-50";

  if (!node) {
    return (
      <aside className={`rounded-3xl border p-5 shadow-2xl ${panelClass}`}>
        <h2 className="font-semibold text-lg">Detail Node</h2>
        <p className={`mt-3 text-sm ${mutedClass}`}>
          Pilih node di graph untuk fokus ke relasi langsungnya.
        </p>
      </aside>
    );
  }

  return (
    <aside
      className={`max-h-[52vh] overflow-auto rounded-3xl border p-5 shadow-2xl ${panelClass}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p
            className={`font-medium text-xs uppercase tracking-wide ${mutedClass}`}
          >
            {node.type}
          </p>
          <h2 className="mt-1 font-semibold text-lg leading-tight">
            {node.label}
          </h2>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs ${softClass}`}>
          {node.id}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <Metric label="Degree" theme={theme} value={node.metrics.degree} />
        <Metric
          label="In Degree"
          theme={theme}
          value={node.metrics.in_degree}
        />
        <Metric
          label="Out Degree"
          theme={theme}
          value={node.metrics.out_degree}
        />
        <Metric label="PageRank" theme={theme} value={node.metrics.pagerank} />
      </dl>

      <div className="mt-6">
        <h3 className="font-semibold">Relasi</h3>
        <div className="mt-3 space-y-2">
          {relationships.map((relationship) => (
            <div
              className={`rounded-2xl border p-3 text-sm ${softClass}`}
              key={relationship.id}
            >
              <div className="font-medium">
                {relationship.source} → {relationship.target}
              </div>
              <div className={`mt-1 ${mutedClass}`}>
                Kepemilikan {relationship.data.percentage}%
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

function Metric({
  label,
  theme,
  value,
}: {
  label: string;
  theme: GraphTheme;
  value: number;
}) {
  const isDark = theme === "dark";

  return (
    <div
      className={
        isDark ? "rounded-2xl bg-white/10 p-3" : "rounded-2xl bg-slate-50 p-3"
      }
    >
      <dt className={isDark ? "text-slate-400" : "text-slate-500"}>{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}
