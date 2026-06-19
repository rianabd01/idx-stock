import type { NetworkNode, PublicationVersion } from "../types";

type GraphToolbarProps = {
  query: string;
  results: NetworkNode[];
  versions: PublicationVersion[];
  onChangeQuery: (query: string) => void;
  onSelectNode: (node: NetworkNode) => void;
};

export function GraphToolbar({
  onChangeQuery,
  onSelectNode,
  query,
  results,
  versions,
}: GraphToolbarProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="font-semibold text-2xl text-slate-950">
            Network Analysis Pemilik Saham
          </h1>
          <p className="mt-1 text-slate-500 text-sm">
            Mock data frontend untuk eksplorasi graph investor dan emiten.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-slate-600 text-sm">
          Periode
          <select className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-950">
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.period_date}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="relative mt-4 max-w-2xl">
        <label className="flex flex-col gap-1 text-slate-600 text-sm">
          Search emiten atau investor
          <input
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            onChange={(event) => onChangeQuery(event.target.value)}
            placeholder="Cari BBCA, investor, klasifikasi, negara..."
            type="search"
            value={query}
          />
        </label>

        {results.length > 0 ? (
          <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            {results.map((node) => (
              <button
                className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-slate-50"
                key={node.id}
                onClick={() => onSelectNode(node)}
                type="button"
              >
                <span>
                  <span className="block font-medium text-slate-950">
                    {node.label}
                  </span>
                  <span className="text-slate-500 text-xs">{node.id}</span>
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600 text-xs capitalize">
                  {node.type}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
