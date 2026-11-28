import type { RiskLevel } from "./risk.js";

/** Authoritative PS-04 data contract. Values are validated and normalized; never coerced. */

export const DOMAINS = [
  "Identity",
  "Commerce",
  "Fulfillment",
  "Billing",
  "Analytics",
  "Platform",
] as const;
export type Domain = (typeof DOMAINS)[number];

export const COMPONENT_TYPES = [
  "Gateway",
  "API",
  "Worker",
  "Database",
  "Cache",
  "Queue",
  "Adapter",
  "Scheduler",
  "Reporting",
  "Policy",
] as const;
export type ComponentType = (typeof COMPONENT_TYPES)[number];

export const CRITICALITY_TIERS = ["Tier 0", "Tier 1", "Tier 2"] as const;
export type Criticality = (typeof CRITICALITY_TIERS)[number];

export const CONTRACT_TYPES = ["API", "Data", "Event", "Auth"] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export const STRENGTHS = ["Hard", "Soft", "Unknown"] as const;
export type Strength = (typeof STRENGTHS)[number];

export const EVIDENCES = ["Confirmed", "Observed", "Inferred"] as const;
export type Evidence = (typeof EVIDENCES)[number];

export const TELEMETRY_STATUSES = ["OK", "Retry", "Timeout"] as const;
export type TelemetryStatus = (typeof TELEMETRY_STATUSES)[number];

export const CHANGE_TYPES = [
  "Unavailable",
  "API incompatible",
  "Event incompatible",
  "Auth incompatible",
  "Schema incompatible",
  "Data incompatible",
] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export const URGENCIES = ["Planned", "Emergency"] as const;
export type Urgency = (typeof URGENCIES)[number];

export const RULE_IDS = ["R1", "R2", "R3", "R4", "R5", "R6"] as const;
export type RuleId = (typeof RULE_IDS)[number];

export interface Component {
  readonly component_id: string;
  readonly name: string;
  readonly domain: Domain;
  readonly type: ComponentType;
  readonly criticality: Criticality;
  readonly version: string | null;
  readonly owner: string | null;
}

export interface Dependency {
  readonly edge_id: string;
  readonly consumer_id: string;
  readonly provider_id: string;
  readonly contract_type: ContractType | null;
  readonly strength: Strength | null;
  readonly evidence: Evidence | null;
}

export interface TelemetryObservation {
  readonly observation_id: string;
  /** Local IST wall-clock time, format YYYY-MM-DD HH:MM:SS. Never converted to UTC. */
  readonly timestamp: string;
  readonly consumer_id: string;
  readonly provider_id: string;
  readonly calls: number;
  readonly status: TelemetryStatus;
  readonly latency_ms: number;
}

export interface Change {
  readonly change_id: string;
  readonly component_id: string;
  readonly change_type: ChangeType;
  readonly description: string;
  readonly urgency: Urgency;
}

export interface Rule {
  readonly rule: RuleId;
  readonly description: string;
}

export interface Dataset {
  readonly components: readonly Component[];
  readonly dependencies: readonly Dependency[];
  readonly changes: readonly Change[];
  readonly rules: readonly Rule[];
  readonly telemetry: readonly TelemetryObservation[];
}

export interface ImpactEntry {
  readonly componentId: string;
  readonly risk: RiskLevel;
  readonly hopCount: number;
  readonly componentIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly pathDependencies: readonly Dependency[];
}

export interface ChangeImpactResult {
  readonly changeId: string;
  readonly root: {
    readonly componentId: string;
    readonly risk: "High";
    readonly hopCount: 0;
    readonly componentIds: readonly string[];
    readonly edgeIds: readonly string[];
  };
  readonly impacts: readonly ImpactEntry[];
  readonly summary: {
    readonly totalAffected: number;
    readonly high: number;
    readonly degraded: number;
    readonly uncertain: number;
    readonly maxHopCount: number;
  };
  readonly semantics: {
    readonly direction: "provider-to-consumer";
    readonly pathRule: "weakest-edge";
    readonly alternativePathRule: "strongest-path-wins";
    readonly outagePrediction: false;
  };
}

export interface ImpactEngine {
  analyzeChange(changeId: string): ChangeImpactResult;
}