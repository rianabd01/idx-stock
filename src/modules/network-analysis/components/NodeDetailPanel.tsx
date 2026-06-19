import type { NetworkEdge, NetworkNode } from "../types";

type NodeDetailPanelProps = {
  node: NetworkNode | null;
  relationships: NetworkEdge[];
};

export function NodeDetailPanel({ node, relationships }: NodeDetailPanelProps) {
  if (!node) {
    return (
      <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-950 text-xl">Detail Node</h2>
        <p className="mt-3 text-slate-500 text-sm">
          Pilih node di graph untuk melihat detail investor atau emiten.
        </p>
      </aside>
    );
  }

  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-slate-500 text-xs uppercase tracking-wide">
            {node.type}
          </p>
          <h2 className="mt-1 font-semibold text-slate-950 text-xl">
            {node.label}
          </h2>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600 text-xs">
          {node.id}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <Metric label="Degree" value={node.metrics.degree} />
        <Metric label="In Degree" value={node.metrics.in_degree} />
        <Metric label="Out Degree" value={node.metrics.out_degree} />
        <Metric label="PageRank" value={node.metrics.pagerank} />
      </dl>

      <div className="mt-6">
        <h3 className="font-semibold text-slate-950">Relasi</h3>
        <div className="mt-3 space-y-2">
          {relationships.map((relationship) => (
            <div
              className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
              key={relationship.id}
            >
              <div className="font-medium text-slate-900">
                {relationship.source} → {relationship.target}
              </div>
              <div className="mt-1 text-slate-500">
                Kepemilikan {relationship.data.percentage}%
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold text-slate-950">{value}</dd>
    </div>
  );
}
