import type { ChangeType, ContractType, Dependency, Urgency } from "./types.js";

/**
 * R2 normalization. Only these five incompatible spellings map to a contract.
 * "Data incompatible" is the explicitly authorized alias for Schema -> Data.
 */
export const CHANGE_TYPE_TO_CONTRACT = {
  "API incompatible": "API",
  "Event incompatible": "Event",
  "Auth incompatible": "Auth",
  "Schema incompatible": "Data",
  "Data incompatible": "Data",
} as const satisfies Record<Exclude<ChangeType, "Unavailable">, ContractType>;

export interface NormalizedChange {
  readonly changeId: string;
  readonly componentId: string;
  readonly changeType: ChangeType;
  readonly requiredContract: ContractType | null;
  readonly urgency: Urgency;
}

/** null means Unavailable: no first-hop contract restriction. */
export function requiredContractFor(changeType: ChangeType): ContractType | null {
  return changeType === "Unavailable" ? null : CHANGE_TYPE_TO_CONTRACT[changeType];
}

/** R2 only. Blank contract_type is ineligible for incompatible changes and eligible for Unavailable. */
export function isFirstHopEligible(
  requiredContract: ContractType | null,
  dependency: Dependency,
): boolean {
  return requiredContract === null || dependency.contract_type === requiredContract;
}
