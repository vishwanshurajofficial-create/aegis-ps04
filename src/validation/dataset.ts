import { AegisError, type AegisErrorCode, type EntityName } from "../domain/errors.js";
import type { Component, Dataset, Dependency, Rule } from "../domain/types.js";
import {
  changeSchema,
  componentSchema,
  datasetContainerSchema,
  dependencySchema,
  parseRecord,
  ruleSchema,
  telemetrySchema,
} from "./schemas.js";
import { validateRuleSet } from "./rules.js";

function assertUnique(
  ids: readonly string[],
  code: AegisErrorCode,
  entity: EntityName,
  field: string,
): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      throw new AegisError(code, "Duplicate " + field + " \"" + id + "\" in " + entity + " records", {
        entity,
        field,
        recordId: id,
      });
    }
    seen.add(id);
  }
}

function requireKnownComponent(
  known: ReadonlySet<string>,
  componentId: string,
  entity: EntityName,
  field: string,
  recordId: string,
): void {
  if (!known.has(componentId)) {
    throw new AegisError(
      entity === "Dependency" ? "UNKNOWN_DEPENDENCY_ENDPOINT" : "UNKNOWN_COMPONENT",
      entity + " " + recordId + ": " + field + " \"" + componentId + "\" does not resolve to a component",
      { entity, field, recordId },
    );
  }
}

/** Structural + referential validation. Every failure is loud; no record is dropped or repaired. */
export function validateDataset(input: unknown): Dataset {
  const container = datasetContainerSchema.safeParse(input);
  if (!container.success) {
    const issue = container.error.issues[0];
    const field = issue === undefined ? "<dataset>" : issue.path.map(String).join(".") || "<dataset>";
    throw new AegisError(
      "INVALID_RECORD",
      "Dataset: field \"" + field + "\" - " + (issue?.message ?? "malformed dataset"),
      { entity: "Dataset", field },
    );
  }

  const components: Component[] = container.data.components.map((raw, index) =>
    parseRecord(componentSchema, "Component", index, raw),
  );
  const dependencies: Dependency[] = container.data.dependencies.map((raw, index) =>
    parseRecord(dependencySchema, "Dependency", index, raw),
  );
  const changes = container.data.changes.map((raw, index) =>
    parseRecord(changeSchema, "Change", index, raw),
  );
  const rules: Rule[] = container.data.rules.map((raw, index) =>
    parseRecord(ruleSchema, "Rule", index, raw),
  );
  const telemetry = container.data.telemetry.map((raw, index) =>
    parseRecord(telemetrySchema, "Telemetry", index, raw),
  );

  assertUnique(
    components.map((record) => record.component_id),
    "DUPLICATE_COMPONENT_ID",
    "Component",
    "component_id",
  );
  assertUnique(
    dependencies.map((record) => record.edge_id),
    "DUPLICATE_EDGE_ID",
    "Dependency",
    "edge_id",
  );
  assertUnique(
    changes.map((record) => record.change_id),
    "DUPLICATE_CHANGE_ID",
    "Change",
    "change_id",
  );
  assertUnique(
    telemetry.map((record) => record.observation_id),
    "DUPLICATE_OBSERVATION_ID",
    "Telemetry",
    "observation_id",
  );

  const known = new Set(components.map((record) => record.component_id));
  for (const dependency of dependencies) {
    requireKnownComponent(known, dependency.consumer_id, "Dependency", "consumer_id", dependency.edge_id);
    requireKnownComponent(known, dependency.provider_id, "Dependency", "provider_id", dependency.edge_id);
  }
  for (const observation of telemetry) {
    requireKnownComponent(known, observation.consumer_id, "Telemetry", "consumer_id", observation.observation_id);
    requireKnownComponent(known, observation.provider_id, "Telemetry", "provider_id", observation.observation_id);
  }
  for (const change of changes) {
    requireKnownComponent(known, change.component_id, "Change", "component_id", change.change_id);
  }

  validateRuleSet(rules);

  return { components, dependencies, changes, rules, telemetry };
}
