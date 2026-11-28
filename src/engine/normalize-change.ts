import { requiredContractFor, type NormalizedChange } from "../domain/change-types.js";
import type { Change } from "../domain/types.js";

export function normalizeChange(change: Change): NormalizedChange {
  return {
    changeId: change.change_id,
    componentId: change.component_id,
    changeType: change.change_type,
    requiredContract: requiredContractFor(change.change_type),
    urgency: change.urgency,
  };
}
