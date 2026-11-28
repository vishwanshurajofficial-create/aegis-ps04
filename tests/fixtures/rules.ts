import { RULE_IDS, type Rule } from "../../src/index.js";

export function suppliedRules(): Rule[] {
  return RULE_IDS.map((rule) => ({ rule, description: "Fixture description for " + rule }));
}
