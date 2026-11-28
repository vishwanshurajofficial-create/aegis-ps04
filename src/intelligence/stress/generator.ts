import { RULE_IDS } from "../../domain/types.js";
import type {
  Change,
  Component,
  Dataset,
  Dependency,
  Evidence,
  Strength,
} from "../../domain/types.js";

export const MAX_STRESS_COMPONENTS = 20_000;
export const MAX_STRESS_DEPENDENCIES = 100_000;

export interface StressProfile {
  readonly id: string;
  readonly components: number;
  readonly dependencies: number;
  readonly seed: number;
}

export const STRESS_PROFILES: readonly StressProfile[] = [
  { id: "participant", components: 60, dependencies: 107, seed: 600107 },
  { id: "small", components: 1_000, dependencies: 4_000, seed: 10004000 },
  { id: "medium", components: 5_000, dependencies: 20_000, seed: 500020000 },
  { id: "large", components: 10_000, dependencies: 40_000, seed: 1000040000 },
];

export interface SyntheticGraphShape {
  readonly weakComponentCount: number;
  readonly selfLoopCount: number;
  readonly cycleEdgeCount: number;
  readonly fanOutEdgeCount: number;
  readonly chainEdgeCount: number;
  readonly disconnectedEdgeCount: number;
  readonly maxOutDegree: number;
  readonly maxInDegree: number;
}

export interface SyntheticGraph {
  readonly profileId: string;
  readonly dataset: Dataset;
  readonly shape: SyntheticGraphShape;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function assertProfile(profile: StressProfile): void {
  if (!Number.isInteger(profile.components) || profile.components < 2) {
    throw new Error("Stress profile requires at least 2 components");
  }
  if (profile.components > MAX_STRESS_COMPONENTS) {
    throw new Error("Stress profile exceeds the " + MAX_STRESS_COMPONENTS + " component safeguard");
  }
  if (!Number.isInteger(profile.dependencies) || profile.dependencies < 1) {
    throw new Error("Stress profile requires at least 1 dependency");
  }
  if (profile.dependencies > MAX_STRESS_DEPENDENCIES) {
    throw new Error("Stress profile exceeds the " + MAX_STRESS_DEPENDENCIES + " dependency safeguard");
  }
  if (!Number.isInteger(profile.seed)) throw new Error("Stress profile seed must be an integer");
}

function componentId(index: number): string {
  return "S" + String(index + 1).padStart(6, "0");
}

function edgeId(index: number): string {
  return "L" + String(index + 1).padStart(6, "0");
}

function pickStrength(random: number): Strength {
  if (random < 0.62) return "Hard";
  if (random < 0.9) return "Soft";
  return "Unknown";
}

function pickEvidence(random: number): Evidence {
  if (random < 0.5) return "Confirmed";
  if (random < 0.8) return "Observed";
  return "Inferred";
}

function weakComponentCount(componentCount: number, dependencies: readonly Dependency[]): number {
  const parent = Array.from({ length: componentCount }, (_, index) => index);
  const find = (value: number): number => {
    let current = value;
    while (parent[current] !== current) {
      parent[current] = parent[parent[current] as number] as number;
      current = parent[current] as number;
    }
    return current;
  };
  const union = (left: number, right: number): void => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parent[leftRoot] = rightRoot;
  };
  for (const dependency of dependencies) {
    union(Number(dependency.provider_id.slice(1)) - 1, Number(dependency.consumer_id.slice(1)) - 1);
  }
  const roots = new Set<number>();
  for (let index = 0; index < componentCount; index += 1) roots.add(find(index));
  return roots.size;
}

export function generateSyntheticGraph(profile: StressProfile): SyntheticGraph {
  assertProfile(profile);
  const random = mulberry32(profile.seed);
  const components: Component[] = Array.from({ length: profile.components }, (_, index) => ({
    component_id: componentId(index),
    name: "Synthetic component " + String(index + 1),
    domain: (["Identity", "Commerce", "Fulfillment", "Billing", "Analytics", "Platform"] as const)[index % 6] ?? "Platform",
    type: (["Gateway", "API", "Worker", "Database", "Cache", "Queue", "Adapter", "Scheduler", "Reporting", "Policy"] as const)[index % 10] ?? "API",
    criticality: (["Tier 0", "Tier 1", "Tier 2"] as const)[index % 3] ?? "Tier 1",
    version: "v1",
    owner: null,
  }));
  const dependencies: Dependency[] = [];
  let selfLoopCount = 0;
  let cycleEdgeCount = 0;
  let fanOutEdgeCount = 0;
  let chainEdgeCount = 0;
  let disconnectedEdgeCount = 0;

  const add = (providerIndex: number, consumerIndex: number, kind: "fanout" | "chain" | "tree" | "random" | "cycle" | "disconnected", forceEvent = false): void => {
    const index = dependencies.length;
    const contract = forceEvent || random() < 0.01 ? "Event" : (["API", "Data", "Event", "Auth"] as const)[index % 4] ?? "API";
    dependencies.push({
      edge_id: edgeId(index),
      consumer_id: componentId(consumerIndex),
      provider_id: componentId(providerIndex),
      contract_type: index % 23 === 22 ? null : contract,
      strength: pickStrength(random()),
      evidence: pickEvidence(random()),
    });
    if (kind === "fanout") fanOutEdgeCount += 1;
    if (kind === "chain") chainEdgeCount += 1;
    if (kind === "disconnected") disconnectedEdgeCount += 1;
    if (kind === "cycle") cycleEdgeCount += 1;
  };

  const fanOut = Math.min(profile.components - 1, Math.max(2, Math.floor(Math.sqrt(profile.components))));
  for (let index = 1; index <= fanOut && dependencies.length < profile.dependencies; index += 1) {
    add(0, index, "fanout", true);
  }

  const disconnectedStart = profile.components >= 10 ? Math.floor(profile.components * 0.8) : profile.components;
  const chainLength = Math.min(disconnectedStart - 1, Math.max(2, Math.floor(profile.dependencies * 0.15)));
  for (let index = 0; index < chainLength && dependencies.length < profile.dependencies; index += 1) {
    add(index, index + 1, "chain");
  }

  for (let index = 1; index < disconnectedStart && dependencies.length < profile.dependencies; index += 1) {
    add(Math.floor((index - 1) / 2), index, "tree");
  }

  let randomIndex = 0;
  while (dependencies.length < profile.dependencies) {
    randomIndex += 1;
    const useDisconnected = disconnectedStart < profile.components && randomIndex % 7 === 0;
    const rangeStart = useDisconnected ? disconnectedStart : 0;
    const rangeLength = useDisconnected ? profile.components - disconnectedStart : disconnectedStart;
    let providerIndex = rangeStart + Math.floor(random() * rangeLength);
    let consumerIndex = rangeStart + Math.floor(random() * rangeLength);
    if (providerIndex === consumerIndex) {
      consumerIndex = rangeStart + ((consumerIndex - rangeStart + 1) % rangeLength);
    }
    const kind = randomIndex % 13 === 0 ? "cycle" : useDisconnected ? "disconnected" : "random";
    if (kind === "cycle") {
      const high = Math.max(providerIndex, consumerIndex);
      const low = Math.min(providerIndex, consumerIndex);
      providerIndex = high;
      consumerIndex = low;
    }
    add(providerIndex, consumerIndex, kind);
    if (randomIndex % 97 === 0 && dependencies.length < profile.dependencies) {
      add(providerIndex, providerIndex, "random");
      selfLoopCount += 1;
    }
  }

  const changes: Change[] = [
    {
      change_id: "CH001",
      component_id: componentId(0),
      change_type: "Event incompatible",
      description: "Synthetic root event change",
      urgency: "Planned",
    },
    {
      change_id: "CH002",
      component_id: componentId(0),
      change_type: "API incompatible",
      description: "Synthetic root API change",
      urgency: "Emergency",
    },
  ];

  const outDegree = new Map<number, number>();
  const inDegree = new Map<number, number>();
  for (const dependency of dependencies) {
    const provider = Number(dependency.provider_id.slice(1)) - 1;
    const consumer = Number(dependency.consumer_id.slice(1)) - 1;
    outDegree.set(provider, (outDegree.get(provider) ?? 0) + 1);
    inDegree.set(consumer, (inDegree.get(consumer) ?? 0) + 1);
  }

  return {
    profileId: profile.id,
    dataset: {
      components,
      dependencies,
      changes,
      rules: RULE_IDS.map((rule) => ({ rule, description: "Synthetic stress rule " + rule })),
      telemetry: [],
    },
    shape: {
      weakComponentCount: weakComponentCount(profile.components, dependencies),
      selfLoopCount,
      cycleEdgeCount,
      fanOutEdgeCount,
      chainEdgeCount,
      disconnectedEdgeCount,
      maxOutDegree: Math.max(...outDegree.values(), 0),
      maxInDegree: Math.max(...inDegree.values(), 0),
    },
  };
}
