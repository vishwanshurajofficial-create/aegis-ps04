import type { RiskLevel } from "../domain/risk.js";
import type { Dependency } from "../domain/types.js";

/**
 * R4, exact precedence. Missing/unknown/inferred never become safe.
 * Only strength and evidence participate; criticality, urgency and telemetry do not.
 */
export function classifyEdgeRisk(dependency: Dependency): RiskLevel {
  if (dependency.strength === null) return "Uncertain";
  if (dependency.evidence === null) return "Uncertain";
  if (dependency.strength === "Unknown") return "Uncertain";
  if (dependency.evidence === "Inferred") return "Uncertain";
  if (dependency.strength === "Hard") return "High";
  return "Degraded";
}
