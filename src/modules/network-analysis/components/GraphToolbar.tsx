import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkNode, PublicationVersion } from "../types";

type GraphToolbarProps = {
  query: string;
  relationshipDepth: number;
  results: NetworkNode[];
  theme: GraphTheme;
  versions: PublicationVersion[];
  onChangeQuery: (query: string) => void;
  onChangeRelationshipDepth: (depth: number) => void;
  onSelectNode: (node: NetworkNode) => void;
  onToggleTheme: () => void;
};

export function GraphToolbar({
  onChangeQuery,
  onChangeRelationshipDepth,
  onSelectNode,
  onToggleTheme,
  query,
  relationshipDepth,
  results,
  theme,
  versions,
}: GraphToolbarProps) {
  const isDark = theme === "dark";
  const panelClass = isDark
    ? "border-white/10 bg-slate-950/75 text-white shadow-black/30 backdrop-blur-xl"
    : "border-slate-200 bg-white/85 text-slate-950 shadow-slate-200/70 backdrop-blur-xl";
  const mutedClass = isDark ? "text-slate-400" : "text-slate-500";
  const fieldClass = isDark
    ? "border-white/10 bg-slate-900/85 text-white placeholder:text-slate-500 focus:border-blue-400 focus:ring-blue-400/15"
    : "border-slate-200 bg-white/90 text-slate-950 placeholder:text-slate-400 focus:border-blue-500 focus:ring-blue-100";

  return (
    <div className={`rounded-3xl border p-4 shadow-2xl ${panelClass}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-semibold text-xl">IDX Network</h1>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            Social network pemilik saham dan emiten.
          </p>
        </div>
        <button
          className={`rounded-full border px-3 py-2 text-xs transition ${
            isDark
              ? "border-white/10 bg-white/10 hover:bg-white/15"
              : "border-slate-200 bg-slate-100 hover:bg-slate-200"
          }`}
          onClick={onToggleTheme}
          type="button"
        >
          {isDark ? "Light" : "Dark"}
        </button>
      </div>

      <div className="mt-4 grid gap-3">
        <label className={`flex flex-col gap-1 text-xs ${mutedClass}`}>
          Search emiten atau investor
          <input
            className={`rounded-2xl border px-4 py-3 outline-none transition focus:ring-4 ${fieldClass}`}
            onChange={(event) => onChangeQuery(event.target.value)}
            placeholder="Cari BBCA, investor, negara..."
            type="search"
            value={query}
          />
        </label>

        <label className={`flex flex-col gap-1 text-xs ${mutedClass}`}>
          Periode
          <select
            className={`rounded-2xl border px-3 py-2 outline-none ${fieldClass}`}
          >
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.period_date}
              </option>
            ))}
          </select>
        </label>

        <label className={`flex flex-col gap-1 text-xs ${mutedClass}`}>
          Tingkat relasi
          <select
            className={`rounded-2xl border px-3 py-2 outline-none ${fieldClass}`}
            onChange={(event) =>
              onChangeRelationshipDepth(Number(event.target.value))
            }
            value={relationshipDepth}
          >
            <option value={1}>1 tingkat</option>
            <option value={2}>2 tingkat</option>
            <option value={3}>3 tingkat</option>
            <option value={4}>4 tingkat</option>
          </select>
        </label>
      </div>

      {results.length > 0 ? (
        <div
          className={`absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-auto rounded-3xl border shadow-2xl ${panelClass}`}
        >
          {results.map((node) => (
            <button
              className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition ${
                isDark ? "hover:bg-white/10" : "hover:bg-slate-100"
              }`}
              key={node.id}
              onClick={() => onSelectNode(node)}
              type="button"
            >
              <span>
                <span className="block font-medium text-sm">{node.label}</span>
                <span className={`text-xs ${mutedClass}`}>{node.id}</span>
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs capitalize ${
                  isDark
                    ? "bg-white/10 text-slate-300"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {node.type}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
