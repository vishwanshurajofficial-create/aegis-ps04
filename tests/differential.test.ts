import { describe, expect, it } from "vitest";
import {
  CHANGE_TYPES,
  CONTRACT_TYPES,
  EVIDENCES,
  RISK_RANK,
  STRENGTHS,
  classifyEdgeRisk,
  createImpactEngine,
  validateDataset,
  type ContractType,
  type Dependency,
  type RiskLevel,
} from "../src/index.js";

/**
 * Independent reference: enumerate every state-simple path in the expanded
 * (component, phase) graph and choose risk first, then hop count, then edge
 * ID sequence. Diffing it against the production BFS catches subtle widest-path
 * or tie-break defects on randomized small graphs.
 */

type Phase = "INITIAL" | "DOWNSTREAM";
interface State {
  componentId: string;
  phase: Phase;
}

interface Candidate {
  risk: RiskLevel;
  hopCount: number;
  componentIds: string[];
  edgeIds: string[];
  pathDependencies: Dependency[];
}

const stateKey = (state: State): string => state.phase + ":" + state.componentId;

function compareSequences(a: readonly string[], b: readonly string[]): number {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (left !== right) return (left ?? "") < (right ?? "") ? -1 : 1;
  }
  return a.length - b.length;
}

function isBetter(candidate: Candidate, current: Candidate): boolean {
  if (RISK_RANK[candidate.risk] !== RISK_RANK[current.risk]) {
    return RISK_RANK[candidate.risk] > RISK_RANK[current.risk];
  }
  if (candidate.hopCount !== current.hopCount) return candidate.hopCount < current.hopCount;
  return compareSequences(candidate.edgeIds, current.edgeIds) < 0;
}

function reference(rootId: string, required: ContractType | null, dependencies: readonly Dependency[]) {
  const byProvider = new Map<string, Dependency[]>();
  for (const edge of dependencies) {
    const list = byProvider.get(edge.provider_id);
    if (list === undefined) byProvider.set(edge.provider_id, [edge]);
    else list.push(edge);
  }

  const best = new Map<string, Candidate>();
  const path: Dependency[] = [];
  const visited = new Set<string>([stateKey({ componentId: rootId, phase: "INITIAL" })]);

  const walk = (state: State): void => {
    if (path.length > 0 && state.componentId !== rootId) {
      const risk = path.reduce<RiskLevel>(
        (acc, edge) => (RISK_RANK[classifyEdgeRisk(edge)] < RISK_RANK[acc] ? classifyEdgeRisk(edge) : acc),
        "High",
      );
      const candidate: Candidate = {
        risk,
        hopCount: path.length,
        componentIds: [rootId, ...path.map((edge) => edge.consumer_id)],
        edgeIds: path.map((edge) => edge.edge_id),
        pathDependencies: [...path],
      };
      const current = best.get(state.componentId);
      if (current === undefined || isBetter(candidate, current)) best.set(state.componentId, candidate);
    }

    for (const edge of byProvider.get(state.componentId) ?? []) {
      if (state.phase === "INITIAL" && required !== null && edge.contract_type !== required) continue;
      const next: State = { componentId: edge.consumer_id, phase: "DOWNSTREAM" };
      const nextKey = stateKey(next);
      if (visited.has(nextKey)) continue;
      visited.add(nextKey);
      path.push(edge);
      walk(next);
      path.pop();
      visited.delete(nextKey);
    }
  };

  walk({ componentId: rootId, phase: "INITIAL" });
  return best;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pick<T>(rnd: () => number, values: readonly T[]): T {
  const value = values[Math.floor(rnd() * values.length)];
  if (value === undefined) throw new Error("cannot pick from an empty list");
  return value;
}

const CONTRACTS: readonly (ContractType | null)[] = [...CONTRACT_TYPES, null];
const STRENGTHS_WITH_NULL = [...STRENGTHS, null] as const;
const EVIDENCES_WITH_NULL = [...EVIDENCES, null] as const;

describe("differential widest-path validation", () => {
  it("matches exhaustive state-simple path enumeration on 80 randomized graphs", () => {
    const ids = ["A", "B", "C", "D"];
    let trialsWithImpacts = 0;
    let maxObservedHop = 0;
    for (let trial = 0; trial < 80; trial += 1) {
      const rnd = createRng(1000 + trial);
      const edgeCount = 3 + Math.floor(rnd() * 4);
      const dependencies: Dependency[] = [];
      for (let index = 0; index < edgeCount; index += 1) {
        dependencies.push({
          edge_id: "L" + String(index + 1).padStart(3, "0"),
          consumer_id: pick(rnd, ids),
          provider_id: pick(rnd, ids),
          contract_type: pick(rnd, CONTRACTS),
          strength: pick(rnd, STRENGTHS_WITH_NULL),
          evidence: pick(rnd, EVIDENCES_WITH_NULL),
        });
      }
      const rootId = pick(rnd, ids);
      const changeType = pick(rnd, CHANGE_TYPES);
      const dataset = validateDataset({
        components: ids.map((id) => ({
          component_id: id,
          name: "Component " + id,
          domain: "Platform",
          type: "API",
          criticality: "Tier 1",
          version: null,
          owner: null,
        })),
        dependencies,
        changes: [
          {
            change_id: "CH001",
            component_id: rootId,
            change_type: changeType,
            description: "randomized change",
            urgency: "Planned",
          },
        ],
        rules: [
          { rule: "R1", description: "d" },
          { rule: "R2", description: "d" },
          { rule: "R3", description: "d" },
          { rule: "R4", description: "d" },
          { rule: "R5", description: "d" },
          { rule: "R6", description: "d" },
        ],
      });

      const required = changeType === "Unavailable" ? null : (() => {
        const map: Record<string, ContractType> = {
          "API incompatible": "API",
          "Event incompatible": "Event",
          "Auth incompatible": "Auth",
          "Schema incompatible": "Data",
          "Data incompatible": "Data",
        };
        const contract = map[changeType];
        if (contract === undefined) throw new Error("unmapped change type " + changeType);
        return contract;
      })();

      const expected = reference(rootId, required, dependencies);
      const result = createImpactEngine(dataset).analyzeChange("CH001");
      const context = "seed " + (1000 + trial) + " root " + rootId + " " + changeType;
      if (expected.size > 0) trialsWithImpacts += 1;
      for (const impact of result.impacts) maxObservedHop = Math.max(maxObservedHop, impact.hopCount);

      expect(result.impacts.map((impact) => impact.componentId), context).toEqual(
        [...expected.keys()].sort(),
      );
      for (const impact of result.impacts) {
        const referenceEntry = expected.get(impact.componentId);
        expect(referenceEntry, context).toBeDefined();
        if (referenceEntry === undefined) continue;
        expect(impact.risk, context + " risk for " + impact.componentId).toBe(referenceEntry.risk);
        expect(impact.hopCount, context + " hops for " + impact.componentId).toBe(referenceEntry.hopCount);
        expect(impact.componentIds, context + " components for " + impact.componentId).toEqual(
          referenceEntry.componentIds,
        );
        expect(impact.edgeIds, context + " edges for " + impact.componentId).toEqual(referenceEntry.edgeIds);
      }
    }
    expect(trialsWithImpacts).toBeGreaterThan(20);
    expect(maxObservedHop).toBeGreaterThanOrEqual(2);
  });
});
