import { readFileSync } from "node:fs";
import * as XLSX from "@e965/xlsx";
import { AegisError } from "../domain/errors.js";
import type { Dataset } from "../domain/types.js";
import { validateDataset } from "../validation/dataset.js";

export const DATA_SHEETS = ["Components", "Dependencies", "Telemetry", "Changes", "Rules"] as const;
export type DataSheet = (typeof DATA_SHEETS)[number];

export const SHEET_HEADERS: Readonly<Record<DataSheet, readonly string[]>> = {
  Components: ["component_id", "name", "domain", "type", "criticality", "version", "owner"],
  Dependencies: ["edge_id", "consumer_id", "provider_id", "contract_type", "strength", "evidence"],
  Telemetry: ["observation_id", "timestamp", "consumer_id", "provider_id", "calls", "status", "latency_ms"],
  Changes: ["change_id", "component_id", "change_type", "description", "urgency"],
  Rules: ["rule", "description"],
};

export const PARTICIPANT_ROW_COUNTS: Readonly<Record<DataSheet, number>> = {
  Components: 60,
  Dependencies: 107,
  Telemetry: 600,
  Changes: 36,
  Rules: 6,
};

type CellValue = string | number | null;
type RawSheet = { readonly header: readonly CellValue[]; readonly rows: readonly (readonly CellValue[])[] };

export interface WorkbookReadResult {
  readonly dataset: Dataset;
  readonly rowCounts: Readonly<Record<DataSheet, number>>;
}

function fail(message: string, field: string, index?: number, recordId?: string): never {
  throw new AegisError("INVALID_RECORD", "Workbook: " + message, {
    entity: "Dataset",
    field,
    index,
    recordId,
  });
}

function cellAt(sheet: XLSX.WorkSheet, row: number, column: number): CellValue {
  const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })] as XLSX.CellObject | undefined;
  if (cell === undefined) return null;
  if (cell.f !== undefined) fail("formula cells are not accepted", XLSX.utils.encode_cell({ r: row, c: column }));
  if (cell.v === undefined || cell.v === null) return null;
  if (cell.t === "s") return typeof cell.v === "string" ? cell.v : fail("text cell has a non-text value", "value");
  if (cell.t === "n") return typeof cell.v === "number" && Number.isFinite(cell.v)
    ? cell.v
    : fail("numeric cell has a non-finite value", "value");
  if (cell.t === "d") fail("date cells must be text timestamps", XLSX.utils.encode_cell({ r: row, c: column }));
  if (cell.t === "b") fail("boolean cells are not accepted", XLSX.utils.encode_cell({ r: row, c: column }));
  fail("error or unsupported cell type", XLSX.utils.encode_cell({ r: row, c: column }));
}

function readSheet(workbook: XLSX.WorkBook, name: DataSheet): RawSheet {
  const sheet = workbook.Sheets[name];
  if (sheet === undefined) fail("missing sheet", name);
  if (sheet["!ref"] === undefined) fail("empty sheet", name);
  if ((sheet["!merges"]?.length ?? 0) > 0) fail("merged cells are not accepted", name);

  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const expected = SHEET_HEADERS[name];
  if (range.s.r !== 0 || range.s.c !== 0) fail("sheet must start at A1", name);
  if (range.e.c !== expected.length - 1) fail("unexpected column count", name);
  if (range.e.r < 1) fail("sheet has no data rows", name);

  const header: CellValue[] = [];
  for (let c = 0; c < expected.length; c += 1) {
    const value = cellAt(sheet, 0, c);
    if (value !== expected[c]) fail("unexpected header in column " + (c + 1), name);
    header.push(value);
  }

  const rows: CellValue[][] = [];
  for (let r = 1; r <= range.e.r; r += 1) {
    const values: CellValue[] = [];
    for (let c = 0; c < expected.length; c += 1) values.push(cellAt(sheet, r, c));
    if (values.every((value) => value === null || value === "")) fail("blank data row", name, r - 1);
    rows.push(values);
  }
  return { header, rows };
}

function requiredText(value: CellValue, sheet: DataSheet, field: string, index: number, recordId?: string): string {
  if (value === null || (typeof value === "string" && value.trim() === "")) {
    fail("missing required " + field, sheet + "." + field, index, recordId);
  }
  if (typeof value !== "string") fail(sheet + "." + field + " must be text", sheet + "." + field, index, recordId);
  return value;
}

function optionalText(value: CellValue, sheet: DataSheet, field: string, index: number, recordId?: string): string | null {
  if (value === null || (typeof value === "string" && value.trim() === "")) return null;
  if (typeof value !== "string") fail(sheet + "." + field + " must be text", sheet + "." + field, index, recordId);
  return value;
}

function requiredNumber(value: CellValue, sheet: DataSheet, field: string, index: number, recordId?: string): number {
  if (typeof value !== "number") fail(sheet + "." + field + " must be a number", sheet + "." + field, index, recordId);
  return value;
}

function idOf(row: readonly CellValue[]): string | undefined {
  const id = row[0];
  return typeof id === "string" && id.trim() !== "" ? id : undefined;
}

export function readWorkbook(path: string): WorkbookReadResult {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(readFileSync(path), { type: "buffer", cellDates: true, cellNF: true });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new AegisError("INVALID_RECORD", "Workbook: cannot read " + path + ": " + detail, { entity: "Dataset", field: "file" });
  }

  const sheets = {} as Record<DataSheet, RawSheet>;
  const rowCounts = {} as Record<DataSheet, number>;
  for (const name of DATA_SHEETS) {
    const sheet = readSheet(workbook, name);
    sheets[name] = sheet;
    rowCounts[name] = sheet.rows.length;
  }

  const components = sheets.Components.rows.map((row, index) => {
    const recordId = idOf(row);
    return {
      component_id: requiredText(row[0] ?? null, "Components", "component_id", index, recordId),
      name: requiredText(row[1] ?? null, "Components", "name", index, recordId),
      domain: requiredText(row[2] ?? null, "Components", "domain", index, recordId),
      type: requiredText(row[3] ?? null, "Components", "type", index, recordId),
      criticality: requiredText(row[4] ?? null, "Components", "criticality", index, recordId),
      version: optionalText(row[5] ?? null, "Components", "version", index, recordId),
      owner: optionalText(row[6] ?? null, "Components", "owner", index, recordId),
    };
  });
  const dependencies = sheets.Dependencies.rows.map((row, index) => {
    const recordId = idOf(row);
    return {
      edge_id: requiredText(row[0] ?? null, "Dependencies", "edge_id", index, recordId),
      consumer_id: requiredText(row[1] ?? null, "Dependencies", "consumer_id", index, recordId),
      provider_id: requiredText(row[2] ?? null, "Dependencies", "provider_id", index, recordId),
      contract_type: optionalText(row[3] ?? null, "Dependencies", "contract_type", index, recordId),
      strength: optionalText(row[4] ?? null, "Dependencies", "strength", index, recordId),
      evidence: optionalText(row[5] ?? null, "Dependencies", "evidence", index, recordId),
    };
  });
  const telemetry = sheets.Telemetry.rows.map((row, index) => {
    const recordId = idOf(row);
    return {
      observation_id: requiredText(row[0] ?? null, "Telemetry", "observation_id", index, recordId),
      timestamp: requiredText(row[1] ?? null, "Telemetry", "timestamp", index, recordId),
      consumer_id: requiredText(row[2] ?? null, "Telemetry", "consumer_id", index, recordId),
      provider_id: requiredText(row[3] ?? null, "Telemetry", "provider_id", index, recordId),
      calls: requiredNumber(row[4] ?? null, "Telemetry", "calls", index, recordId),
      status: requiredText(row[5] ?? null, "Telemetry", "status", index, recordId),
      latency_ms: requiredNumber(row[6] ?? null, "Telemetry", "latency_ms", index, recordId),
    };
  });
  const changes = sheets.Changes.rows.map((row, index) => {
    const recordId = idOf(row);
    return {
      change_id: requiredText(row[0] ?? null, "Changes", "change_id", index, recordId),
      component_id: requiredText(row[1] ?? null, "Changes", "component_id", index, recordId),
      change_type: requiredText(row[2] ?? null, "Changes", "change_type", index, recordId),
      description: requiredText(row[3] ?? null, "Changes", "description", index, recordId),
      urgency: requiredText(row[4] ?? null, "Changes", "urgency", index, recordId),
    };
  });
  const rules = sheets.Rules.rows.map((row, index) => {
    const recordId = idOf(row);
    return {
      rule: requiredText(row[0] ?? null, "Rules", "rule", index, recordId),
      description: requiredText(row[1] ?? null, "Rules", "description", index, recordId),
    };
  });

  const dataset = validateDataset({ components, dependencies, telemetry, changes, rules });
  return { dataset, rowCounts };
}

// shortcut: pins the published participant row counts, relax when a second pack or updated workbook is supported.
export function readParticipantWorkbook(path: string): Dataset {
  const { dataset, rowCounts } = readWorkbook(path);
  for (const name of DATA_SHEETS) {
    const expected = PARTICIPANT_ROW_COUNTS[name];
    const actual = rowCounts[name];
    if (actual !== expected) {
      fail("expected " + expected + " rows in " + name + ", found " + actual, name);
    }
  }
  return dataset;
}