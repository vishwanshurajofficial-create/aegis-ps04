import { z } from "zod";
import { CONTRACT_TYPES, EVIDENCES, STRENGTHS } from "../../domain/types.js";
import type { CounterfactualScenario, DependencyOverrides } from "./types.js";

const nonBlank = z.string().trim().min(1, "must not be blank");

const overridesSchema = z
  .object({
    strength: z.enum(STRENGTHS).nullable().optional(),
    evidence: z.enum(EVIDENCES).nullable().optional(),
    contractType: z.enum(CONTRACT_TYPES).nullable().optional(),
  })
  .strict()
  .refine(
    (overrides) => Object.values(overrides).some((value) => value !== undefined),
    "at least one override is required",
  );

const overrideOperationSchema = z
  .object({
    type: z.literal("OVERRIDE_DEPENDENCY"),
    edgeId: nonBlank,
    assumptionReason: nonBlank,
    overrides: overridesSchema,
  })
  .strict();

const excludeOperationSchema = z
  .object({
    type: z.literal("EXCLUDE_DEPENDENCY"),
    edgeId: nonBlank,
    assumptionReason: nonBlank,
  })
  .strict();

export const counterfactualScenarioSchema = z
  .object({
    scenarioId: nonBlank,
    title: nonBlank,
    description: nonBlank,
    operations: z.array(z.discriminatedUnion("type", [overrideOperationSchema, excludeOperationSchema])).min(1),
  })
  .strict();

export class ScenarioValidationError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super("Scenario: field \"" + field + "\" - " + message);
    this.name = "ScenarioValidationError";
    this.field = field;
  }
}

function normalizeOverrides(input: {
  readonly strength?: "Hard" | "Soft" | "Unknown" | null | undefined;
  readonly evidence?: "Confirmed" | "Observed" | "Inferred" | null | undefined;
  readonly contractType?: "API" | "Data" | "Event" | "Auth" | null | undefined;
}): DependencyOverrides {
  const output: { -readonly [K in keyof DependencyOverrides]: DependencyOverrides[K] } = {};
  if (input.strength !== undefined) output.strength = input.strength;
  if (input.evidence !== undefined) output.evidence = input.evidence;
  if (input.contractType !== undefined) output.contractType = input.contractType;
  return output;
}

export function parseCounterfactualScenario(input: unknown): CounterfactualScenario {
  const parsed = counterfactualScenarioSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue === undefined ? "<scenario>" : issue.path.map(String).join(".") || "<scenario>";
    throw new ScenarioValidationError(field, issue?.message ?? "malformed scenario");
  }
  return {
    ...parsed.data,
    operations: parsed.data.operations.map((operation) => operation.type === "OVERRIDE_DEPENDENCY"
      ? { ...operation, overrides: normalizeOverrides(operation.overrides) }
      : operation),
  };
}
