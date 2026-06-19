import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkEdge, NetworkNode } from "../types";

type NodeDetailPanelProps = {
  node: NetworkNode | null;
  nodes: NetworkNode[];
  relationships: NetworkEdge[];
  theme: GraphTheme;
};

function formatValue(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 4,
  }).format(value);
}

function getNodeLabel(nodes: NetworkNode[], nodeId: string) {
  return nodes.find((item) => item.id === nodeId)?.label ?? nodeId;
}

function getTypeLabel(type: NetworkNode["type"]) {
  return type === "company" ? "Emiten" : "Investor";
}

export function NodeDetailPanel({
  node,
  nodes,
  relationships,
  theme,
}: NodeDetailPanelProps) {
  const isDark = theme === "dark";
  const panelClass = isDark
    ? "border-stone-700/55 bg-stone-950/50 text-stone-100 shadow-stone-950/18 backdrop-blur-md"
    : "border-stone-300/55 bg-stone-50/55 text-stone-900 shadow-stone-300/18 backdrop-blur-md";
  const mutedClass = isDark ? "text-stone-400" : "text-stone-500";
  const softClass = isDark
    ? "border-stone-700 bg-stone-900/80"
    : "border-stone-200 bg-stone-100/80";

  if (!node) {
    return;
  }

  return (
    <aside
      className={`group max-h-[52vh] overflow-auto rounded-md border p-5 shadow-lg transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-xl ${panelClass}`}
    >
      <div>
        <p
          className={`font-medium text-xs uppercase tracking-wide ${mutedClass}`}
        >
          {getTypeLabel(node.type)}
        </p>
        <h2 className="mt-1 truncate font-semibold text-base leading-tight">
          {node.label}
        </h2>
      </div>

      <div className="max-h-0 overflow-hidden opacity-0 transition-all duration-300 ease-out group-hover:max-h-[44vh] group-hover:opacity-100">
        <div className="mt-5">
          <h3 className="font-semibold text-sm">Relasi</h3>
          <div className="mt-3 max-h-[32vh] space-y-2 overflow-y-auto pr-1">
            {relationships.length > 0 ? (
              relationships.map((relationship) => (
                <div
                  className={`rounded-sm border p-3 text-sm ${softClass}`}
                  key={relationship.id}
                >
                  <div className="font-medium">
                    {getNodeLabel(nodes, relationship.source)} →{" "}
                    {getNodeLabel(nodes, relationship.target)}
                  </div>
                  <div className={`mt-1 ${mutedClass}`}>
                    Kepemilikan {formatValue(relationship.data.percentage)}%
                  </div>
                </div>
              ))
            ) : (
              <p className={`text-sm ${mutedClass}`}>
                Belum ada relasi langsung untuk node ini.
              </p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
