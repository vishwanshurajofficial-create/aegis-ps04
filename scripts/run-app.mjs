#!/usr/bin/env node
// AEGIS local application server. Binds to 127.0.0.1 only.
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { createWorkspace } = await import(join(root, "dist/app/workspace.js"));
const { createAppServer } = await import(join(root, "dist/app/server.js"));

const args = process.argv.slice(2);
function flag(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

const workbookPath = flag("--workbook") ?? process.env.AEGIS_WORKBOOK ?? null;
const port = Number(flag("--port") ?? process.env.AEGIS_PORT ?? 5173);
const staticDir = join(root, "web/dist");

const workspace = createWorkspace();
if (workbookPath !== null) {
  const result = workspace.loadWorkbookFile(resolve(workbookPath));
  if (!result.accepted) {
    console.error("Workbook failed to load:");
    for (const error of result.errors) console.error(" - [" + error.code + "] " + error.message);
    process.exit(1);
  }
  console.log("Workbook loaded: " + result.status.sourceName + " (" + result.status.counts?.components + " components, " + result.status.counts?.dependencies + " dependencies)");
}

if (!existsSync(join(staticDir, "index.html"))) {
  console.warn("Warning: web/dist not found. Run `npm run build:web` to build the frontend.");
}

const server = createAppServer(workspace, { port, host: "127.0.0.1", staticDir });
server.listen(port, "127.0.0.1", () => {
  console.log("AEGIS running at http://127.0.0.1:" + port);
});
