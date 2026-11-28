import { z } from "zod";
import { CHANGE_TYPES, CONTRACT_TYPES, EVIDENCES, STRENGTHS, URGENCIES } from "../domain/types.js";

/** Wire contracts for the local AEGIS API. Inputs are validated at the trust boundary. */

export const dependencyOverridesSchema = z
  .object({
    strength: z.enum(STRENGTHS).nullish(),
    evidence: z.enum(EVIDENCES).nullish(),
    contractType: z.enum(CONTRACT_TYPES).nullish(),
  })
  .refine(
    (value) => value.strength !== undefined || value.evidence !== undefined || value.contractType !== undefined,
    { message: "overrides must set at least one field" },
  );

export const scenarioOperationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("OVERRIDE_DEPENDENCY"),
    edgeId: z.string().min(1),
    assumptionReason: z.string().min(1),
    overrides: dependencyOverridesSchema,
  }),
  z.object({
    type: z.literal("EXCLUDE_DEPENDENCY"),
    edgeId: z.string().min(1),
    assumptionReason: z.string().min(1),
  }),
]);

export const scenarioSchema = z.object({
  scenarioId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  operations: z.array(scenarioOperationSchema).min(1),
});

export const customChangeSchema = z.object({
  change_id: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "change ID must be alphanumeric with - or _"),
  component_id: z.string().min(1),
  change_type: z.enum(CHANGE_TYPES),
  description: z.string().min(1).max(500),
  urgency: z.enum(URGENCIES),
});

export const analyzeRequestSchema = z.object({
  changeId: z.string().min(1).max(64),
});

export const scenarioEvaluateSchema = z.object({
  changeId: z.string().min(1).max(64),
  scenario: scenarioSchema,
});

export const proofGenerateSchema = z.object({
  changeId: z.string().min(1).max(64),
  scenario: scenarioSchema.optional(),
});

export const benchmarkExecuteSchema = z.object({
  mode: z.enum(["PRACTICE", "UNSEEN"]),
  changeId: z.string().min(1).max(64).optional(),
  customChange: customChangeSchema.optional(),
});

export type ScenarioInput = z.infer<typeof scenarioSchema>;
export type CustomChangeInput = z.infer<typeof customChangeSchema>;
