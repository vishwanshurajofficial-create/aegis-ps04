import { describe, expect, it } from "vitest";
import { classifyEdgeRisk, type Evidence, type Strength } from "../src/index.js";
import { dependency } from "./fixtures/dependencies.js";

const strengths = ["Hard", "Soft", "Unknown", null] as const;
const evidences = ["Confirmed", "Observed", "Inferred", null] as const;

const expected: Record<string, string> = {
  "Hard|Confirmed": "High",
  "Hard|Observed": "High",
  "Hard|Inferred": "Uncertain",
  "Hard|null": "Uncertain",
  "Soft|Confirmed": "Degraded",
  "Soft|Observed": "Degraded",
  "Soft|Inferred": "Uncertain",
  "Soft|null": "Uncertain",
  "Unknown|Confirmed": "Uncertain",
  "Unknown|Observed": "Uncertain",
  "Unknown|Inferred": "Uncertain",
  "Unknown|null": "Uncertain",
  "null|Confirmed": "Uncertain",
  "null|Observed": "Uncertain",
  "null|Inferred": "Uncertain",
  "null|null": "Uncertain",
};

describe("R4 edge risk classification", () => {
  for (const strength of strengths) {
    for (const evidence of evidences) {
      it("classifies strength " + String(strength) + " with evidence " + String(evidence), () => {
        const edge = dependency("L001", "S002", "S001", "API", strength as Strength | null, evidence as Evidence | null);
        expect(classifyEdgeRisk(edge)).toBe(expected[String(strength) + "|" + String(evidence)]);
      });
    }
  }

  it("is pure and ignores edge identity fields", () => {
    const a = dependency("L001", "S002", "S001", "API", "Hard", "Confirmed");
    const b = dependency("L999", "S060", "S050", "Data", "Hard", "Confirmed");
    expect(classifyEdgeRisk(a)).toBe("High");
    expect(classifyEdgeRisk(b)).toBe("High");
  });
});
