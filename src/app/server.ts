import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

import { AegisError } from "../domain/errors.js";
import type { z } from "zod";
import type { ScenarioInput, CustomChangeInput } from "./contracts.js";
import {
  analyzeRequestSchema,
  benchmarkExecuteSchema,
  proofGenerateSchema,
  scenarioEvaluateSchema,
} from "./contracts.js";
import type { Workspace } from "./workspace.js";

/** Local-only HTTP surface. Bind to 127.0.0.1; never expose on 0.0.0.0. */

export interface ServerOptions {
  readonly port: number;
  readonly host: string;
  readonly staticDir: string | null;
  readonly importSizeLimitBytes: number;
  readonly jsonSizeLimitBytes: number;
}

const DEFAULT_IMPORT_LIMIT = 25 * 1024 * 1024;
const DEFAULT_JSON_LIMIT = 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(payload);
}

function sendError(response: ServerResponse, status: number, code: string, message: string): void {
  sendJson(response, status, { error: { code, message } });
}

function statusForAegisError(error: AegisError): number {
  if (error.code === "UNKNOWN_CHANGE" || error.code === "UNKNOWN_COMPONENT") return 404;
  if (error.code === "DUPLICATE_CHANGE_ID" || error.code === "DUPLICATE_COMPONENT_ID" || error.code === "DUPLICATE_EDGE_ID") return 409;
  return 400;
}

function readBody(request: IncomingMessage, limitBytes: number): Promise<Buffer> {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    request.on("data", (chunk: Buffer) => {
      size += chunk.byteLength;
      if (size > limitBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (tooLarge) {
        rejectPromise(new Error("BODY_TOO_LARGE"));
        return;
      }
      resolvePromise(Buffer.concat(chunks));
    });
    request.on("error", rejectPromise);
  });
}

async function readJson(request: IncomingMessage, limitBytes: number): Promise<unknown> {
  const body = await readBody(request, limitBytes);
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    throw new Error("BODY_NOT_JSON");
  }
}

function parseWith<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue === undefined ? "" : issue.path.join(".");
    throw new AegisError("INVALID_RECORD", (issue?.message ?? "Invalid request") + (path === "" ? "" : " at " + path), {
      entity: "Dataset",
      field: path === "" ? undefined : path,
    });
  }
  return result.data;
}

function originAllowed(request: IncomingMessage, host: string, port: number): boolean {
  const origin = request.headers.origin;
  if (origin === undefined) return true; // non-browser client or same-origin navigation
  const allowed = new Set([
    "http://" + host + ":" + port,
    "http://127.0.0.1:" + port,
    "http://localhost:" + port,
  ]);
  return allowed.has(origin);
}

function serveStatic(response: ServerResponse, staticDir: string, urlPath: string): void {
  let decoded = urlPath;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    sendError(response, 400, "INVALID_RECORD", "Invalid asset path");
    return;
  }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  if (relative.includes("..") || relative.includes("\\") || relative.includes("\0")) {
    sendError(response, 400, "INVALID_RECORD", "Invalid asset path");
    return;
  }
  const target = resolve(join(staticDir, normalize(relative)));
  if (!target.startsWith(resolve(staticDir))) {
    sendError(response, 400, "INVALID_RECORD", "Invalid asset path");
    return;
  }
  const filePath = existsSync(target) && statSync(target).isFile() ? target : join(staticDir, "index.html");
  if (!existsSync(filePath)) {
    sendError(response, 503, "INVALID_RECORD", "Frontend build is missing. Run npm run build:web first.");
    return;
  }
  const type = CONTENT_TYPES[extname(filePath)] ?? "application/octet-stream";
  response.writeHead(200, { "content-type": type, "cache-control": "no-store" });
  createReadStream(filePath).pipe(response);
}

function securityHeaders(host: string, port: number): Record<string, string> {
  return {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "content-security-policy":
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; frame-ancestors 'none'",
    "cross-origin-opener-policy": "same-origin",
    "x-aegis-bind": host + ":" + port,
  };
}

export function createAppServer(workspace: Workspace, options: Partial<ServerOptions> = {}): Server {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 5173;
  const staticDir = options.staticDir ?? null;
  const importLimit = options.importSizeLimitBytes ?? DEFAULT_IMPORT_LIMIT;
  const jsonLimit = options.jsonSizeLimitBytes ?? DEFAULT_JSON_LIMIT;

  return createHttpServer((request, response) => {
    for (const [name, value] of Object.entries(securityHeaders(host, port))) response.setHeader(name, value);
    void handle(request, response).catch((error: unknown) => {
      if (response.headersSent) {
        response.end();
        return;
      }
      if (error instanceof AegisError) {
        sendError(response, statusForAegisError(error), error.code, error.message);
        return;
      }
      if (error instanceof Error && error.message === "BODY_TOO_LARGE") {
        sendError(response, 413, "INVALID_RECORD", "Request body exceeds the size limit");
        return;
      }
      if (error instanceof Error && error.message === "BODY_NOT_JSON") {
        sendError(response, 400, "INVALID_RECORD", "Request body is not valid JSON");
        return;
      }
      sendError(response, 500, "INVALID_RECORD", "Request failed");
    });
  });

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", "http://" + host + ":" + port);
    const path = url.pathname;
    const method = request.method ?? "GET";

    if (!originAllowed(request, host, port)) {
      sendError(response, 403, "INVALID_RECORD", "Request origin is not allowed");
      return;
    }

    if (method === "GET" && path === "/api/health") {
      sendJson(response, 200, { status: "ok", datasetLoaded: workspace.status().loaded });
      return;
    }
    if (method === "GET" && path === "/api/dataset/status") {
      sendJson(response, 200, workspace.status());
      return;
    }
    if (method === "POST" && path === "/api/dataset/import") {
      const body = await readBody(request, importLimit);
      sendJson(response, 200, workspace.loadWorkbookBuffer(body, importLimit));
      return;
    }
    if (method === "GET" && path === "/api/overview") {
      sendJson(response, 200, workspace.overview());
      return;
    }
    if (method === "GET" && path === "/api/components") {
      sendJson(response, 200, workspace.components());
      return;
    }
    const componentMatch = /^\/api\/components\/([A-Za-z0-9_-]+)$/.exec(path);
    if (method === "GET" && componentMatch !== null) {
      sendJson(response, 200, workspace.component(decodeURIComponent(componentMatch[1] ?? "")));
      return;
    }
    if (method === "GET" && path === "/api/dependencies") {
      sendJson(response, 200, workspace.dependencies());
      return;
    }
    const dependencyMatch = /^\/api\/dependencies\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(path);
    if (method === "GET" && dependencyMatch !== null) {
      sendJson(response, 200, workspace.dependenciesBetween(
        decodeURIComponent(dependencyMatch[1] ?? ""),
        decodeURIComponent(dependencyMatch[2] ?? ""),
      ));
      return;
    }
    if (method === "GET" && path === "/api/changes") {
      sendJson(response, 200, workspace.changes());
      return;
    }
    const analyzeMatch = /^\/api\/changes\/([A-Za-z0-9_-]+)\/analyze$/.exec(path);
    if (method === "POST" && analyzeMatch !== null) {
      parseWith(analyzeRequestSchema, await readJson(request, jsonLimit));
      sendJson(response, 200, workspace.analyze(decodeURIComponent(analyzeMatch[1] ?? "")));
      return;
    }
    if (method === "GET" && path === "/api/intelligence/reconciliation") {
      sendJson(response, 200, workspace.reconciliation());
      return;
    }
    if (method === "GET" && path === "/api/intelligence/reconciliation.md") {
      response.writeHead(200, { "content-type": "text/markdown; charset=utf-8" });
      response.end(workspace.reconciliationMarkdown());
      return;
    }
    const frontierMatch = /^\/api\/intelligence\/frontier\/([A-Za-z0-9_-]+)$/.exec(path);
    if (method === "GET" && frontierMatch !== null) {
      sendJson(response, 200, workspace.frontier(decodeURIComponent(frontierMatch[1] ?? "")));
      return;
    }
    if (method === "POST" && path === "/api/scenarios/evaluate") {
      const input = parseWith(scenarioEvaluateSchema, await readJson(request, jsonLimit));
      sendJson(response, 200, workspace.evaluateScenario(input.changeId, input.scenario as ScenarioInput));
      return;
    }
    if (method === "POST" && path === "/api/proofs/generate") {
      const input = parseWith(proofGenerateSchema, await readJson(request, jsonLimit));
      sendJson(response, 200, workspace.generateProof(input.changeId, input.scenario as ScenarioInput | undefined));
      return;
    }
    if (method === "POST" && path === "/api/benchmark/execute") {
      const input = parseWith(benchmarkExecuteSchema, await readJson(request, jsonLimit));
      sendJson(response, 200, workspace.runBenchmark(
        input.mode,
        input.changeId,
        input.customChange as CustomChangeInput | undefined,
      ));
      return;
    }

    if (method === "GET" || method === "HEAD") {
      if (path.startsWith("/api/")) {
        sendError(response, 404, "INVALID_RECORD", "Unknown endpoint");
        return;
      }
      if (staticDir !== null) {
        serveStatic(response, staticDir, path);
        return;
      }
      sendError(response, 404, "INVALID_RECORD", "Unknown endpoint");
      return;
    }
    sendError(response, 405, "INVALID_RECORD", "Method not allowed");
  }
}
