# AEGIS Product Architecture

AEGIS 1.0 is a local-first engineering intelligence workspace. The deterministic
engines built in CORE 0.1 through INTELLIGENCE 0.3C remain the sole calculation
authority; the application layer exists to serve them, never to replace them.

## Layers

```text
web/ (React + Vite)          src/app/ (Node HTTP)         src/ (existing engines)
  pages 8 sections    →        routes + Zod validation  →   engine / intelligence /
  components                   workspace service layer       workbook / validation
  typed API client (api.ts)    127.0.0.1 only               unchanged semantics
```

- **Frontend (`web/`)** — React 19 + TypeScript + Vite + Cytoscape.js. The UI never
  recalculates risk, path selection or reconciliation. Every number comes from a
  local API response produced by the existing modules.
- **Application services (`src/app/workspace.ts`)** — owns the loaded dataset,
  session run log and per-session result caches; calls `createImpactEngine`,
  `reconcileTelemetry`, `analyzeUncertaintyFrontier`, `createCounterfactualEngine`,
  `validateScenario` and `createChangeProof` directly.
- **HTTP surface (`src/app/server.ts`)** — Node `node:http`, bound to `127.0.0.1`,
  Zod-validated request bodies, size limits, origin checks, typed errors without
  stack traces, static serving of `web/dist` with traversal rejection.

## API contracts

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | liveness + dataset-loaded flag |
| `GET /api/dataset/status` | validation state, counts, actionable errors |
| `POST /api/dataset/import` | workbook bytes (size-limited), temp-file staging, always cleaned |
| `GET /api/overview` | computed ecosystem metrics, reconciliation counts, cycles |
| `GET /api/components`, `/api/components/:id` | inventory + provider/consumer/telemetry detail |
| `GET /api/dependencies`, `/api/dependencies/:consumer/:provider` | records + reconciliation status |
| `GET /api/changes` | the 36 practice changes |
| `POST /api/changes/:changeId/analyze` | official engine output (cached per session) |
| `GET /api/intelligence/reconciliation[.md]` | 0.3A report, JSON or Markdown |
| `GET /api/intelligence/frontier/:changeId` | 0.3B frontier result |
| `POST /api/scenarios/evaluate` | 0.3B/0.3C counterfactual result |
| `POST /api/proofs/generate` | 0.3C ChangeProof + rendered Markdown |
| `POST /api/benchmark/execute` | practice run or unseen-input prediction |

Report downloads are produced client-side (Blob) from these responses; the server
never writes report files and no filesystem paths are exposed over HTTP.

## Data lifecycle

1. **Load** — explicit workbook path at startup (`npm run app -- --workbook …`) or
   interactive import. `readParticipantWorkbook` enforces the exact participant
   shape (60/107/600/36/6 rows) and full schema validation. Imports are staged in
   a random temp file and removed in a `finally` block, success or failure.
2. **Analyze** — all computations run against the immutable in-memory `Dataset`.
   Counterfactuals clone an overlay; the original is never mutated.
3. **Cache** — per-session maps for analysis and frontier results, keyed by change
   ID, cleared when a new dataset is loaded.
4. **Export** — JSON/Markdown downloads come from the same deterministic report
   renderers used by the CLI tools.

## Frontend structure

- `web/src/data.tsx` — shared dataset state (React context; no global state library).
- `web/src/api.ts` — single typed client with central `ApiError` handling.
- `web/src/components/` — `AppShell`, `DataTable`, `DependencyGraph` (Cytoscape),
  `ScenarioBuilder`, `ChangeProofViewer`, `EvidencePanel`, `PathViewer`, badges,
  metric cards and state blocks.
- `web/src/pages/` — one module per product section (8 total).
- Routing is hash-based (`#/simulator` etc.), so browser back/forward works and the
  static server needs no SPA rewrite rules.

## Determinism boundaries

- Official reports (practice, telemetry, uncertainty, counterfactual, change proof)
  remain byte-deterministic; the web layer adds no timestamps to them.
- The app's session run log is in-memory runtime state and is labelled as such.
- Benchmark "unseen" runs analyze a temporary dataset containing the custom change;
  the 36 official Changes records are never overwritten.
