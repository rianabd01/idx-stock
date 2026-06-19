import type { StylesheetJson } from "cytoscape";

export const graphStyles: StylesheetJson = [
  {
    selector: "node",
    style: {
      "background-color": "#2563eb",
      "border-color": "#1e3a8a",
      "border-width": 2,
      color: "#111827",
      "font-size": 12,
      label: "data(label)",
      "text-background-color": "#ffffff",
      "text-background-opacity": 0.85,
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
      "border-color": "#166534",
      shape: "round-rectangle",
    },
  },
  {
    selector: "edge",
    style: {
      width: "mapData(percentage, 1, 55, 1, 8)",
      "line-color": "#94a3b8",
      "target-arrow-color": "#94a3b8",
      "target-arrow-shape": "triangle",
      "curve-style": "bezier",
      label: "data(label)",
      "font-size": 10,
      color: "#475569",
      "text-background-color": "#ffffff",
      "text-background-opacity": 0.8,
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
  {
    selector: ".faded",
    style: {
      opacity: 0.25,
    },
  },
];
