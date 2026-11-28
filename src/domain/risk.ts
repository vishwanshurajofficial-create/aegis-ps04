/** R4/R5 risk lattice. Higher rank wins in the strongest-path computation. */

export const RISK_LEVELS = ["Uncertain", "Degraded", "High"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const RISK_RANK: Readonly<Record<RiskLevel, number>> = {
  Uncertain: 1,
  Degraded: 2,
  High: 3,
};

/** Threshold passes run strongest first so the first threshold that reaches a component is its maximum-bottleneck risk. */
export const RISK_ORDER: readonly RiskLevel[] = ["High", "Degraded", "Uncertain"];
