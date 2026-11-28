# AEGIS Security Model

AEGIS is a local engineering simulation environment, not a production deployment
controller. Its security posture is deliberately narrow.

## Network boundary

- The HTTP server binds to `127.0.0.1` only (`scripts/run-app.mjs` hardcodes the
  loopback host). It is never exposed on `0.0.0.0`.
- Request origins are checked: browser requests from foreign origins receive 403.
  Requests without an `Origin` header (curl, same-origin navigations) are allowed.
- Response headers include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin` and a
  restrictive `Content-Security-Policy` (`default-src 'self'`, no remote hosts).
- No outbound network calls exist anywhere in the runtime. No analytics, no
  trackers, no external models or APIs.

## Request validation

- JSON bodies are Zod-validated at the trust boundary (`src/app/contracts.ts`);
  scenarios additionally pass `validateScenario`, and unseen changes pass the
  documented Changes schema plus referential checks (known component, new change ID).
- JSON body limit: 1 MB. Workbook import limit: 25 MB. Oversized bodies receive 413.
- Unknown `/api/*` routes return 404; errors are typed
  (`{ error: { code, message } }`) and never carry stack traces or internal paths.

## Workbook handling

- Only the expected workbook format is accepted: `readParticipantWorkbook`
  enforces the exact five sheets, headers, row counts (60/107/600/36/6) and full
  cell-level schema validation. Malformed workbooks are rejected loudly and are
  never silently repaired.
- Uploads are staged in a random temp file (client filenames are never used as
  paths, so path traversal and unsafe names cannot reach the filesystem) and the
  staging directory is deleted in a `finally` block on success and failure.
- A failed import never destroys the currently loaded dataset.

## Filesystem boundaries

- Static asset serving resolves within `web/dist` after percent-decoding and
  rejects traversal (`..`, backslashes, NUL bytes).
- The server performs no arbitrary file reads or writes. The only filesystem
  writes in the application are the temporary import staging file.
- Report export happens in the browser (Blob downloads) from in-memory responses.

## Data privacy

- Telemetry records and workbook contents never leave the machine.
- Reports contain no secrets or credentials; deterministic reports contain no
  timestamps or random IDs.
- `JURY_ONLY_Validation.xlsx` is never read by any code path.

## Known limits

- Any process on the same machine can call the local API; there is no
  authentication layer because the threat model is a single-user local tool.
- The CSP allows inline styles (required by the graph toolkit); scripts are
  restricted to same-origin.
