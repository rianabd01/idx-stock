# Graph Report - idx-stock  (2026-07-19)

## Corpus Check
- 54 files · ~1,127,327 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 396 nodes · 551 edges · 27 communities (20 shown, 7 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `11cc8d9d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- NetworkGraph.tsx
- icon.tsx
- biome.json
- compilerOptions
- devDependencies
- dependencies
- What You Must Do When Invoked
- components.json
- RTK Commands by Workflow
- xlsx_to_csv.py
- slot.tsx
- graphify reference: extra exports and benchmark
- generate_network_graph.py
- graphify reference: query, path, explain
- README.md
- graphify reference: add a URL and watch a folder
- graphify reference: commit hook and native AGENTS.md integration
- graphify reference: incremental update and cluster-only
- This is NOT the Next.js you know
- graphify reference: GitHub clone and cross-repo merge
- graphify reference: transcribe video and audio
- postcss.config.mjs
- CLAUDE.md
- extraction-spec.md
- idx-stcok-backend
- GraphToolbar.tsx

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `What You Must Do When Invoked` - 12 edges
3. `RTK Commands by Workflow` - 11 edges
4. `get_network_analysis()` - 10 edges
5. `get_network_node_subgraph()` - 10 edges
6. `useAnimateIconContext()` - 10 edges
7. `getVariants()` - 10 edges
8. `/graphify` - 10 edges
9. `convert_xlsx_to_csv()` - 9 edges
10. `NetworkGraph()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `RootLayout()` --calls--> `cn()`  [EXTRACTED]
  src/app/layout.tsx → src/lib/utils.ts
- `IconWrapper()` --calls--> `cn()`  [EXTRACTED]
  src/components/animate-ui/icons/icon.tsx → src/lib/utils.ts
- `IconComponent()` --calls--> `useAnimateIconContext()`  [EXTRACTED]
  src/components/animate-ui/icons/moon-star.tsx → src/components/animate-ui/icons/icon.tsx
- `IconComponent()` --calls--> `useAnimateIconContext()`  [EXTRACTED]
  src/components/animate-ui/icons/square-dashed-kanban.tsx → src/components/animate-ui/icons/icon.tsx
- `IconComponent()` --calls--> `useAnimateIconContext()`  [EXTRACTED]
  src/components/animate-ui/icons/sun.tsx → src/components/animate-ui/icons/icon.tsx

## Import Cycles
- None detected.

## Communities (27 total, 7 thin omitted)

### Community 0 - "NetworkGraph.tsx"
Cohesion: 0.08
Nodes (38): MoonStar(), GraphToolbar(), GraphToolbarProps, formatMetric(), MetricsSummary(), MetricsSummaryProps, NetworkAnalysisPage(), buildAdjacency() (+30 more)

### Community 1 - "icon.tsx"
Cohesion: 0.19
Nodes (12): inter, metadata, RootLayout(), sora, AnyProps, DOMMotionProps, mergeProps(), mergeRefs() (+4 more)

### Community 2 - "biome.json"
Cohesion: 0.06
Nodes (31): source, assist, actions, next, react, files, ignoreUnknown, includes (+23 more)

### Community 3 - "compilerOptions"
Cohesion: 0.06
Nodes (30): dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, ./src/* (+22 more)

### Community 4 - "devDependencies"
Cohesion: 0.07
Nodes (26): babel-plugin-react-compiler, @biomejs/biome, devDependencies, babel-plugin-react-compiler, @biomejs/biome, tailwindcss, @tailwindcss/postcss, @types/node (+18 more)

### Community 5 - "dependencies"
Cohesion: 0.08
Nodes (25): class-variance-authority, clsx, cytoscape, lucide-react, motion, next, dependencies, class-variance-authority (+17 more)

### Community 6 - "What You Must Do When Invoked"
Cohesion: 0.08
Nodes (24): For /graphify add and --watch, For /graphify query, For the commit hook and native AGENTS.md integration, For --update and --cluster-only, /graphify, Honesty Rules, Interpreter guard for subcommands, Part A - Structural extraction for code files (+16 more)

### Community 7 - "components.json"
Cohesion: 0.09
Nodes (22): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+14 more)

### Community 8 - "RTK Commands by Workflow"
Cohesion: 0.10
Nodes (18): 1. Think Before Coding, 2. Simplicity First, 3. Surgical Changes, 4. Goal-Driven Execution, Analysis & Debug (70-90% savings), Build & Compile (80-90% savings), Files & Search (60-75% savings), Git (59-80% savings) (+10 more)

### Community 9 - "xlsx_to_csv.py"
Cohesion: 0.19
Nodes (18): date, Element, cell_text(), col_to_index(), convert_xlsx_to_csv(), iter_sheet_rows(), main(), Return zero-based column index from an Excel cell reference like 'C12'. (+10 more)

### Community 10 - "slot.tsx"
Cohesion: 0.25
Nodes (19): Any, BaseModel, active_version(), ensure_analytics_schema(), get_cached(), get_connection(), get_network_analysis(), get_network_node_subgraph() (+11 more)

### Community 11 - "graphify reference: extra exports and benchmark"
Cohesion: 0.22
Nodes (8): graphify reference: extra exports and benchmark, Step 6b - Wiki (only if --wiki flag), Step 7 - Neo4j export (only if --neo4j or --neo4j-push flag), Step 7a - FalkorDB export (only if --falkordb or --falkordb-push flag), Step 7b - SVG export (only if --svg flag), Step 7c - GraphML export (only if --graphml flag), Step 7d - MCP server (only if --mcp flag), Step 8 - Token reduction benchmark (only if total_words > 5000)

### Community 12 - "generate_network_graph.py"
Cohesion: 0.32
Nodes (11): build_graph(), canonical_name(), canonical_tokens(), create_graph_schema(), fuzzy_match_company(), get_rows(), main(), normalize_entity_name() (+3 more)

### Community 13 - "graphify reference: query, path, explain"
Cohesion: 0.33
Nodes (5): For /graphify explain, For /graphify path, graphify reference: query, path, explain, Step 0 — Constrained query expansion (REQUIRED before traversal), Step 1 — Traversal

### Community 14 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

### Community 15 - "graphify reference: add a URL and watch a folder"
Cohesion: 0.50
Nodes (3): For /graphify add, For --watch, graphify reference: add a URL and watch a folder

### Community 16 - "graphify reference: commit hook and native AGENTS.md integration"
Cohesion: 0.50
Nodes (3): For git commit hook, For native AGENTS.md integration (Trae), graphify reference: commit hook and native AGENTS.md integration

### Community 17 - "graphify reference: incremental update and cluster-only"
Cohesion: 0.50
Nodes (3): For --cluster-only, For --update (incremental re-extraction), graphify reference: incremental update and cluster-only

### Community 26 - "GraphToolbar.tsx"
Cohesion: 0.09
Nodes (31): AnimateIcon(), AnimateIconContext, AnimateIconContextValue, AnimateIconProps, AnyProps, composeEventHandlers(), DefaultIconProps, getVariants() (+23 more)

## Knowledge Gaps
- **183 isolated node(s):** `$schema`, `enabled`, `clientKind`, `useIgnoreFile`, `ignoreUnknown` (+178 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `!.next` connect `biome.json` to `icon.tsx`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **What connects `$schema`, `enabled`, `clientKind` to the rest of the system?**
  _183 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `NetworkGraph.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08145363408521303 - nodes in this community are weakly interconnected._
- **Should `biome.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.06451612903225806 - nodes in this community are weakly interconnected._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.07407407407407407 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.08 - nodes in this community are weakly interconnected._