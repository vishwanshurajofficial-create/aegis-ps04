import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as XLSX from "@e965/xlsx";
import { afterEach, describe, expect, it } from "vitest";
import {
  DATA_SHEETS,
  SHEET_HEADERS,
  readParticipantWorkbook,
  readWorkbook,
  type DataSheet,
} from "../src/index.js";
import { expectAegisError } from "./fixtures/dataset.js";

type Cell = string | number | null;
type Rows = Record<DataSheet, readonly (readonly Cell[])[]>;

const defaults: Rows = {
  Components: [
    ["S001", "Orders API", "Commerce", "API", "Tier 1", null, null],
    ["S002", "Checkout", "Commerce", "Worker", "Tier 1", null, null],
  ],
  Dependencies: [["L001", "S002", "S001", null, null, null]],
  Telemetry: [["OBS001", "2026-08-01 12:11:00", "S002", "S001", 10, "OK", 120]],
  Changes: [["CH001", "S001", "API incompatible", "Orders API changes", "Planned"]],
  Rules: [
    ["R1", "Direction"],
    ["R2", "First hop"],
    ["R3", "Propagation"],
    ["R4", "Edge risk"],
    ["R5", "Path risk"],
    ["R6", "Simulated risk"],
  ],
};

const temporaryDirectories: string[] = [];

afterEach(() => {
  while (temporaryDirectories.length > 0) {
    const directory = temporaryDirectories.pop();
    if (directory !== undefined) rmSync(directory, { recursive: true, force: true });
  }
});

function writeWorkbook(
  overrides: Partial<Rows> = {},
  omit: DataSheet | undefined = undefined,
  mutate?: (sheet: XLSX.WorkSheet, name: DataSheet) => void,
): string {
  const workbook = XLSX.utils.book_new();
  for (const name of DATA_SHEETS) {
    if (name === omit) continue;
    const rows = overrides[name] ?? defaults[name];
    const header = [...SHEET_HEADERS[name]];
    const sheet = XLSX.utils.aoa_to_sheet([header, ...rows.map((row) => [...row])]);
    mutate?.(sheet, name);
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  }
  const directory = mkdtempSync(join(tmpdir(), "aegis-workbook-"));
  temporaryDirectories.push(directory);
  const path = join(directory, "PS04.xlsx");
  writeFileSync(path, XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Uint8Array);
  return path;
}

describe("strict workbook adapter", () => {
  it("reads the five data sheets, preserves IDs, and normalizes optional blanks", () => {
    const { dataset, rowCounts } = readWorkbook(writeWorkbook());
    expect(dataset.components.map((component) => component.component_id)).toEqual(["S001", "S002"]);
    expect(dataset.components[0]?.version).toBeNull();
    expect(dataset.components[0]?.owner).toBeNull();
    expect(dataset.dependencies[0]?.contract_type).toBeNull();
    expect(dataset.dependencies[0]?.strength).toBeNull();
    expect(dataset.dependencies[0]?.evidence).toBeNull();
    expect(dataset.telemetry[0]?.timestamp).toBe("2026-08-01 12:11:00");
    expect(dataset.changes[0]?.change_id).toBe("CH001");
    expect(dataset.rules).toHaveLength(6);
    expect(rowCounts).toEqual({ Components: 2, Dependencies: 1, Telemetry: 1, Changes: 1, Rules: 6 });
  });

  it("rejects a missing required text cell with the sheet and row", () => {
    const path = writeWorkbook({ Components: [[1, "Orders API", "Commerce", "API", "Tier 1", null, null]] });
    const error = expectAegisError(() => readWorkbook(path), "INVALID_RECORD");
    expect(error.message).toContain("Components.component_id must be text");
  });

  it("rejects a missing required data sheet", () => {
    const error = expectAegisError(() => readWorkbook(writeWorkbook({}, "Dependencies")), "INVALID_RECORD");
    expect(error.message).toContain("missing sheet");
  });

  it("rejects a wrong header, extra column, formula, and date cell", () => {
    const header = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.A1 = { t: "s", v: "wrong" };
      })),
      "INVALID_RECORD",
    );
    expect(header.message).toContain("unexpected header");

    const column = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") {
          sheet.H1 = { t: "s", v: "extra" };
          sheet["!ref"] = "A1:H2";
        }
      })),
      "INVALID_RECORD",
    );
    expect(column.message).toContain("unexpected column count");

    const formula = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.A2 = { t: "n", v: 1, f: "=1" };
      })),
      "INVALID_RECORD",
    );
    expect(formula.message).toContain("formula cells");

    const uncachedFormula = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.A2 = { t: "n", f: "=1" };
      })),
      "INVALID_RECORD",
    );
    expect(uncachedFormula.message).toContain("formula cells");

    const date = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.A2 = { t: "d", v: new Date("2026-01-01T00:00:00Z") };
      })),
      "INVALID_RECORD",
    );
    expect(date.message).toContain("date cells");

    const boolean = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.A2 = { t: "b", v: true };
      })),
      "INVALID_RECORD",
    );
    expect(boolean.message).toContain("boolean cells");

    const errorCell = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.A2 = { t: "e", v: 42 };
      })),
      "INVALID_RECORD",
    );
    expect(errorCell.message).toContain("unsupported cell type");

    const optionalNumber = expectAegisError(
      () => readWorkbook(writeWorkbook({}, undefined, (sheet, name) => {
        if (name === "Components") sheet.F2 = { t: "n", v: 1 };
      })),
      "INVALID_RECORD",
    );
    expect(optionalNumber.message).toContain("Components.version must be text");
  });

  it("rejects a blank required cell and a blank data row", () => {
    const blank = expectAegisError(
      () => readWorkbook(writeWorkbook({
        Components: [["", "Orders API", "Commerce", "API", "Tier 1", null, null]],
      })),
      "INVALID_RECORD",
    );
    expect(blank.message).toContain("missing required component_id");

    const row = expectAegisError(
      () => readWorkbook(writeWorkbook({
        Components: [
          ["S001", "Orders API", "Commerce", "API", "Tier 1", null, null],
          [null, null, null, null, null, null, null],
          ["S002", "Checkout", "Commerce", "Worker", "Tier 1", null, null],
        ],
      })),
      "INVALID_RECORD",
    );
    expect(row.message).toContain("blank data row");
  });

  it("normalizes empty-string optional cells to null", () => {
    const { dataset } = readWorkbook(writeWorkbook({
      Components: [
        ["S001", "Orders API", "Commerce", "API", "Tier 1", "1.0.0", ""],
        ["S002", "Checkout", "Commerce", "Worker", "Tier 1", null, null],
      ],
    }));
    expect(dataset.components[0]?.version).toBe("1.0.0");
    expect(dataset.components[0]?.owner).toBeNull();
  });

  it("reports an unreadable workbook path", () => {
    const error = expectAegisError(() => readWorkbook("/no/such/aegis-workbook.xlsx"), "INVALID_RECORD");
    expect(error.message).toContain("cannot read");
  });

  it("keeps endpoint integrity in the existing dataset validator", () => {
    const path = writeWorkbook({
      Dependencies: [["L001", "S999", "S001", null, null, null]],
    });
    const error = expectAegisError(() => readWorkbook(path), "UNKNOWN_DEPENDENCY_ENDPOINT");
    expect(error.recordId).toBe("L001");
    expect(error.field).toBe("consumer_id");
  });

  it("pins the published participant row counts", () => {
    const error = expectAegisError(() => readParticipantWorkbook(writeWorkbook()), "INVALID_RECORD");
    expect(error.message).toContain("expected 60 rows in Components, found 2");
  });
});