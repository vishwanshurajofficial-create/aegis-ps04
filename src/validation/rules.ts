import { AegisError } from "../domain/errors.js";
import { RULE_IDS, type Rule } from "../domain/types.js";

/** Exactly R1..R6, once each. Descriptions are stored but semantics live in typed code. */
export function validateRuleSet(rules: readonly Rule[]): void {
  const seen = new Set<string>();
  for (const rule of rules) {
    if (seen.has(rule.rule)) {
      throw new AegisError("DUPLICATE_RULE", "Rule " + rule.rule + " is supplied more than once", {
        entity: "Rule",
        field: "rule",
        recordId: rule.rule,
      });
    }
    seen.add(rule.rule);
  }
  const missing = RULE_IDS.filter((id) => !seen.has(id));
  if (missing.length > 0) {
    throw new AegisError("MISSING_RULE", "Missing required rule(s): " + missing.join(", "), {
      entity: "Rule",
      field: "rule",
    });
  }
}
