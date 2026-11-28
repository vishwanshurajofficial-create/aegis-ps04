import type { Change, ChangeType, Urgency } from "../../src/index.js";

export function change(
  changeId: string,
  componentId: string,
  changeType: ChangeType = "Unavailable",
  urgency: Urgency = "Planned",
): Change {
  return {
    change_id: changeId,
    component_id: componentId,
    change_type: changeType,
    description: "Fixture change " + changeId,
    urgency,
  };
}
