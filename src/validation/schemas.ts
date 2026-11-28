import { z } from "zod";
import { AegisError, type AegisErrorCode, type EntityName } from "../domain/errors.js";
import {
  CHANGE_TYPES,
  COMPONENT_TYPES,
  CONTRACT_TYPES,
  CRITICALITY_TIERS,
  DOMAINS,
  EVIDENCES,
  RULE_IDS,
  STRENGTHS,
  TELEMETRY_STATUSES,
  URGENCIES,
} from "../domain/types.js";

/**
 * Blank optional spreadsheet cells become explicit null, never silently dropped.
 * Missing optional dependency fields are unknown, not safe defaults.
 */
const blankToNull = (value: unknown): unknown =>
  value === undefined || value === null || (typeof value === "string" && value.trim() === "")
    ? null
    : value;

const nullableString = z.preprocess(blankToNull, z.string().nullable());

export const componentSchema = z.object({
  component_id: z.string().min(1),
  name: z.string(),
  domain: z.enum(DOMAINS),
  type: z.enum(COMPONENT_TYPES),
  criticality: z.enum(CRITICALITY_TIERS),
  version: nullableString,
  owner: nullableString,
});

export const dependencySchema = z.object({
  edge_id: z.string().min(1),
  consumer_id: z.string().min(1),
  provider_id: z.string().min(1),
  contract_type: z.preprocess(blankToNull, z.enum(CONTRACT_TYPES).nullable()),
  strength: z.preprocess(blankToNull, z.enum(STRENGTHS).nullable()),
  evidence: z.preprocess(blankToNull, z.enum(EVIDENCES).nullable()),
});

export const changeSchema = z.object({
  change_id: z.string().min(1),
  component_id: z.string().min(1),
  change_type: z.enum(CHANGE_TYPES),
  description: z.string(),
  urgency: z.enum(URGENCIES),
});

export const ruleSchema = z.object({
  rule: z.enum(RULE_IDS),
  description: z.string(),
});

const TIMESTAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

/** Validates a local IST wall-clock timestamp without timezone conversion. */
export function isValidIstTimestamp(value: string): boolean {
  const match = TIMESTAMP_PATTERN.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= daysInMonth;
}

export const telemetrySchema = z.object({
  observation_id: z.string().min(1),
  timestamp: z.string().refine(isValidIstTimestamp, {
    message: "expected YYYY-MM-DD HH:MM:SS",
  }),
  consumer_id: z.string().min(1),
  provider_id: z.string().min(1),
  calls: z.number().int().min(0),
  status: z.enum(TELEMETRY_STATUSES),
  latency_ms: z.number().int().min(0),
});

export const datasetContainerSchema = z.object({
  components: z.array(z.unknown()),
  dependencies: z.array(z.unknown()),
  changes: z.array(z.unknown()),
  rules: z.array(z.unknown()),
  telemetry: z.array(z.unknown()).default([]),
});

const ID_FIELDS: Partial<Record<EntityName, string>> = {
  Component: "component_id",
  Dependency: "edge_id",
  Change: "change_id",
  Rule: "rule",
  Telemetry: "observation_id",
};

export function readRecordId(raw: unknown, entity: EntityName): string | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const field = ID_FIELDS[entity];
  if (field === undefined) return undefined;
  const value = (raw as Record<string, unknown>)[field];
  return typeof value === "string" ? value : undefined;
}

const ENUM_ISSUE_CODES: ReadonlySet<string> = new Set(["invalid_value", "invalid_enum_value"]);

export function parseRecord<S extends z.ZodType>(
  schema: S,
  entity: EntityName,
  index: number,
  raw: unknown,
): z.output<S> {
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;

  const issue = parsed.error.issues[0];
  const field = issue === undefined ? "<record>" : issue.path.map(String).join(".") || "<record>";
  const detail = issue === undefined ? "malformed record" : issue.message;
  const recordId = readRecordId(raw, entity);
  const code: AegisErrorCode =
    issue !== undefined && ENUM_ISSUE_CODES.has(issue.code as string) ? "INVALID_ENUM" : "INVALID_RECORD";
  const label = recordId === undefined ? entity + "[" + index + "]" : entity + "[" + index + "] " + recordId;

  throw new AegisError(code, label + ": field \"" + field + "\" - " + detail, {
    entity,
    field,
    recordId,
    index,
  });
}
