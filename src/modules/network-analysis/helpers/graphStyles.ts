import type { StylesheetJson } from "cytoscape";

export type GraphTheme = "dark" | "light";

export function getGraphStyles(theme: GraphTheme): StylesheetJson {
  const isDark = theme === "dark";

  return [
    {
      selector: "node",
      style: {
        "background-color": isDark ? "#64748b" : "#64748b",
        "border-color": isDark ? "#94a3b8" : "#475569",
        "border-width": 1.5,
        color: isDark ? "#d6d3d1" : "#292524",
        "font-family": "Sora, Arial, sans-serif",
        "font-size": 11,
        label: "data(label)",
        "text-background-color": isDark ? "#1c1917" : "#f5f5f4",
        "text-background-opacity": 0.68,
        "text-background-padding": "2px",
        "text-valign": "bottom",
        width: "mapData(pagerank, 0.08, 0.25, 28, 56)",
        height: "mapData(pagerank, 0.08, 0.25, 28, 56)",
      },
    },
    {
      selector: 'node[type = "company"]',
      style: {
        "background-color": isDark ? "#6b8f71" : "#7a9b81",
        "border-color": isDark ? "#9caf9e" : "#55705a",
        shape: "round-rectangle",
      },
    },
    {
      selector: "edge",
      style: {
        width: "mapData(percentage, 1, 55, 1, 6)",
        "line-color": isDark ? "#57534e" : "#a8a29e",
        "target-arrow-color": isDark ? "#57534e" : "#a8a29e",
        "target-arrow-shape": "triangle",
        "curve-style": "bezier",
        label: "data(label)",
        "font-family": "Sora, Arial, sans-serif",
        "font-size": 9,
        color: isDark ? "#c7c2bd" : "#57534e",
        "text-background-color": isDark ? "#1c1917" : "#f5f5f4",
        "text-background-opacity": 0.64,
        "text-background-padding": "2px",
      },
    },
    {
      selector: ".selected",
      style: {
        "border-color": "#d6a15d",
        "border-width": 4,
      },
    },
  ];
}
