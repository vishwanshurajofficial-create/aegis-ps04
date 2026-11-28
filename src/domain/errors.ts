export const AEGIS_ERROR_CODES = [
  "UNKNOWN_CHANGE",
  "UNKNOWN_COMPONENT",
  "DUPLICATE_COMPONENT_ID",
  "DUPLICATE_EDGE_ID",
  "DUPLICATE_CHANGE_ID",
  "DUPLICATE_OBSERVATION_ID",
  "UNKNOWN_DEPENDENCY_ENDPOINT",
  "MISSING_RULE",
  "DUPLICATE_RULE",
  "INVALID_ENUM",
  "INVALID_RECORD",
  "PROOF_EVIDENCE_MISSING",
] as const;
export type AegisErrorCode = (typeof AEGIS_ERROR_CODES)[number];

export type EntityName = "Dataset" | "Component" | "Dependency" | "Change" | "Rule" | "Telemetry";

export interface AegisErrorDetails {
  readonly entity: EntityName;
  readonly field?: string | undefined;
  readonly recordId?: string | undefined;
  readonly index?: number | undefined;
}

/** Typed domain failure. Mirrors spreadsheet entity/field so import errors stay actionable. */
export class AegisError extends Error {
  readonly code: AegisErrorCode;
  readonly entity: EntityName;
  readonly field: string | undefined;
  readonly recordId: string | undefined;
  readonly index: number | undefined;

  constructor(code: AegisErrorCode, message: string, details: AegisErrorDetails) {
    super(message);
    this.name = "AegisError";
    this.code = code;
    this.entity = details.entity;
    this.field = details.field;
    this.recordId = details.recordId;
    this.index = details.index;
  }
}
