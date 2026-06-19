import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkEdge, NetworkNode } from "../types";

type NodeDetailPanelProps = {
  node: NetworkNode | null;
  relationships: NetworkEdge[];
  theme: GraphTheme;
};

function formatValue(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 4,
  }).format(value);
}

export function NodeDetailPanel({
  node,
  relationships,
  theme,
}: NodeDetailPanelProps) {
  const isDark = theme === "dark";
  const panelClass = isDark
    ? "border-stone-700/70 bg-stone-950/82 text-stone-100 shadow-stone-950/30 backdrop-blur-xl"
    : "border-stone-300/80 bg-stone-50/88 text-stone-900 shadow-stone-300/40 backdrop-blur-xl";
  const mutedClass = isDark ? "text-stone-400" : "text-stone-500";
  const softClass = isDark
    ? "border-stone-700 bg-stone-900/80"
    : "border-stone-200 bg-stone-100/80";

  if (!node) {
    return (
      <aside
        className={`group rounded-md border p-5 shadow-lg transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-xl ${panelClass}`}
      >
        <h2 className="font-semibold text-base">Detail Node</h2>
        <div className="max-h-0 overflow-hidden opacity-0 transition-all duration-300 ease-out group-hover:mt-3 group-hover:max-h-24 group-hover:opacity-100">
          <p className={`text-sm ${mutedClass}`}>
            Pilih node di graph untuk fokus ke relasi terkaitnya.
          </p>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={`group max-h-[52vh] overflow-auto rounded-md border p-5 shadow-lg transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-xl ${panelClass}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p
            className={`font-medium text-xs uppercase tracking-wide ${mutedClass}`}
          >
            {node.type}
          </p>
          <h2 className="mt-1 truncate font-semibold text-base leading-tight">
            {node.label}
          </h2>
        </div>
        <span className={`shrink-0 rounded-sm px-2 py-1 text-xs ${softClass}`}>
          {node.id}
        </span>
      </div>

      <div className="max-h-0 overflow-hidden opacity-0 transition-all duration-300 ease-out group-hover:max-h-[44vh] group-hover:opacity-100">
        <dl className="mt-5 grid grid-cols-2 gap-2 text-sm">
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
          <Metric
            label="PageRank"
            theme={theme}
            value={node.metrics.pagerank}
          />
        </dl>

        <div className="mt-6">
          <h3 className="font-semibold text-sm">Relasi</h3>
          <div className="mt-3 space-y-2">
            {relationships.map((relationship) => (
              <div
                className={`rounded-sm border p-3 text-sm ${softClass}`}
                key={relationship.id}
              >
                <div className="truncate font-medium">
                  {relationship.source} → {relationship.target}
                </div>
                <div className={`mt-1 ${mutedClass}`}>
                  Kepemilikan {formatValue(relationship.data.percentage)}%
                </div>
              </div>
            ))}
          </div>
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
        isDark
          ? "rounded-sm bg-stone-900/80 p-3"
          : "rounded-sm bg-stone-100 p-3"
      }
    >
      <dt className={isDark ? "text-stone-400" : "text-stone-500"}>{label}</dt>
      <dd className="mt-1 truncate font-semibold tabular-nums">
        {formatValue(value)}
      </dd>
    </div>
  );
}
