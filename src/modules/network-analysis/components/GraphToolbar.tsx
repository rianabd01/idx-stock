import { MoonStar } from "@/components/animate-ui/icons/moon-star";
import { Sun } from "@/components/animate-ui/icons/sun";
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
    ? "border-stone-700/70 bg-stone-950/82 text-stone-100 shadow-stone-950/30 backdrop-blur-xl"
    : "border-stone-300/55 bg-stone-50/58 text-stone-900 shadow-stone-300/20 backdrop-blur-md";
  const mutedClass = isDark ? "text-stone-400" : "text-stone-500";
  const fieldClass = isDark
    ? "border-stone-700 bg-stone-900/90 text-stone-100 placeholder:text-stone-500 focus:border-stone-500 focus:ring-stone-500/10"
    : "border-stone-300/60 bg-stone-50/60 text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:ring-stone-300/30";

  return (
    <div className={`rounded-md border p-4 shadow-lg ${panelClass}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-semibold text-lg tracking-tight">
            IDX STOCK WATCH
          </h1>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            Social network pemilik saham dan emiten.
          </p>
        </div>
        <button
          className={`rounded-sm border px-3 py-2 text-xs transition ${
            isDark
              ? "border-stone-700 bg-stone-900/80 hover:bg-stone-800"
              : "border-stone-300 bg-stone-100 hover:bg-stone-200"
          }`}
          onClick={onToggleTheme}
          type="button"
        >
          {isDark ? (
            <MoonStar size={20} animateOnHover />
          ) : (
            <Sun size={20} animateOnHover />
          )}
        </button>
      </div>

      <div className="mt-4 grid gap-3">
        <label className={`flex flex-col gap-1 text-xs ${mutedClass}`}>
          Cari
          <input
            className={`rounded-sm border px-3 py-2.5 outline-none transition focus:ring-4 ${fieldClass}`}
            onChange={(event) => onChangeQuery(event.target.value)}
            placeholder="Cari saham atau investor..."
            type="search"
            value={query}
          />
        </label>

        <label className={`flex flex-col gap-1 text-xs ${mutedClass}`}>
          Periode
          <select
            className={`rounded-sm border px-3 py-2 outline-none ${fieldClass}`}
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
            className={`rounded-sm border px-3 py-2 outline-none ${fieldClass}`}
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
          className={`absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-auto rounded-md border shadow-lg ${panelClass}`}
        >
          {results.map((node) => (
            <button
              className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition ${
                isDark ? "hover:bg-stone-800/70" : "hover:bg-stone-100"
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
                className={`rounded-sm px-2 py-1 text-xs capitalize ${
                  isDark
                    ? "bg-stone-800 text-stone-300"
                    : "bg-stone-200 text-stone-600"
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
