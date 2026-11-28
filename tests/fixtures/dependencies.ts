import type { ContractType, Dependency, Evidence, Strength } from "../../src/index.js";

export function dependency(
  edgeId: string,
  consumerId: string,
  providerId: string,
  contractType: ContractType | null = null,
  strength: Strength | null = null,
  evidence: Evidence | null = null,
): Dependency {
  return {
    edge_id: edgeId,
    consumer_id: consumerId,
    provider_id: providerId,
    contract_type: contractType,
    strength,
    evidence,
  };
}

/**
 * Purpose-built reciprocal cycles using the mandated IDs. These are synthetic
 * test records only; they do not assert the real workbook directions/attributes.
 */
export function reciprocalCycleFixtures(): Dependency[] {
  return [
    dependency("L056", "S037", "S032", "API", "Hard", "Confirmed"),
    dependency("L062", "S032", "S037", "API", "Hard", "Confirmed"),
    dependency("L076", "S047", "S042", "API", "Hard", "Confirmed"),
    dependency("L082", "S042", "S047", "API", "Hard", "Confirmed"),
  ];
}
