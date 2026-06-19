import type { StylesheetJson } from "cytoscape";

export type GraphTheme = "dark" | "light";

export function getGraphStyles(theme: GraphTheme): StylesheetJson {
  const isDark = theme === "dark";

  return [
    {
      selector: "node",
      style: {
        "background-color": "#2563eb",
        "border-color": isDark ? "#93c5fd" : "#1e3a8a",
        "border-width": 2,
        color: isDark ? "#e5e7eb" : "#111827",
        "font-size": 12,
        label: "data(label)",
        "text-background-color": isDark ? "#020617" : "#ffffff",
        "text-background-opacity": 0.78,
        "text-background-padding": "3px",
        "text-valign": "bottom",
        width: "mapData(pagerank, 0.08, 0.25, 32, 64)",
        height: "mapData(pagerank, 0.08, 0.25, 32, 64)",
      },
    },
    {
      selector: 'node[type = "company"]',
      style: {
        "background-color": "#16a34a",
        "border-color": isDark ? "#86efac" : "#166534",
        shape: "round-rectangle",
      },
    },
    {
      selector: "edge",
      style: {
        width: "mapData(percentage, 1, 55, 1, 8)",
        "line-color": isDark ? "#475569" : "#94a3b8",
        "target-arrow-color": isDark ? "#64748b" : "#94a3b8",
        "target-arrow-shape": "triangle",
        "curve-style": "bezier",
        label: "data(label)",
        "font-size": 10,
        color: isDark ? "#cbd5e1" : "#475569",
        "text-background-color": isDark ? "#020617" : "#ffffff",
        "text-background-opacity": 0.76,
        "text-background-padding": "2px",
      },
    },
    {
      selector: ".selected",
      style: {
        "border-color": "#f97316",
        "border-width": 5,
      },
    },
  ];
}
