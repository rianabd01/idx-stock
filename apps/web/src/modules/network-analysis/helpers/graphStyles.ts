import type { StylesheetJson } from "cytoscape";
import type { NetworkNodeType } from "../types";

export type GraphTheme = "dark" | "light";

export function getNetworkHoverColor(theme: GraphTheme) {
  return theme === "dark" ? "#fbbf24" : "#b45309";
}

export function getNetworkNodeColor(
  type: NetworkNodeType,
  theme: GraphTheme,
  selected = false,
) {
  if (selected) return "#ef4444";
  if (type === "company") return theme === "dark" ? "#4ade80" : "#15803d";
  return theme === "dark" ? "#60a5fa" : "#2563eb";
}

export function getGraphStyles(theme: GraphTheme): StylesheetJson {
  const isDark = theme === "dark";

  return [
    {
      selector: "node",
      style: {
        "background-color": getNetworkNodeColor("investor", theme),
        "border-color": isDark ? "#94a3b8" : "#475569",
        "border-width": 0.75,
        color: isDark ? "#d6d3d1" : "#292524",
        "font-family": "Sora, Arial, sans-serif",
        "font-size": 11,
        label: "data(label)",
        "text-background-color": isDark ? "#1c1917" : "#f5f5f4",
        "text-background-opacity": 0.68,
        "text-background-padding": "2px",
        "text-valign": "bottom",
        "min-zoomed-font-size": 8,
        width: "data(diameter)",
        height: "data(diameter)",
      },
    },
    {
      selector: 'node[type = "company"]',
      style: {
        "background-color": getNetworkNodeColor("company", theme),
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
        "arrow-scale": 1.35,
        "curve-style": "bezier",
        label: "data(label)",
        "font-family": "Sora, Arial, sans-serif",
        "font-size": 9,
        "min-zoomed-font-size": 8,
        color: isDark ? "#c7c2bd" : "#57534e",
        "text-background-color": isDark ? "#1c1917" : "#f5f5f4",
        "text-background-opacity": 0.64,
        "text-background-padding": "2px",
      },
    },
    {
      selector: ".selected",
      style: {
        "border-color": "#ef4444",
        "border-width": 4,
      },
    },
    {
      selector: "node.hover-neighborhood",
      style: {
        "background-color": getNetworkHoverColor(theme),
        "border-color": getNetworkHoverColor(theme),
        "z-index": 2,
      },
    },
    {
      selector: "edge.hover-neighborhood",
      style: {
        "line-color": getNetworkHoverColor(theme),
        "target-arrow-color": getNetworkHoverColor(theme),
        "z-index": 1,
      },
    },
  ];
}
