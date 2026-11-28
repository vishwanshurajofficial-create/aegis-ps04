import type { Component } from "../../src/index.js";

export function component(id: string, overrides: Partial<Component> = {}): Component {
  return {
    component_id: id,
    name: "Component " + id,
    domain: "Platform",
    type: "API",
    criticality: "Tier 1",
    version: null,
    owner: null,
    ...overrides,
  };
}

export function components(...ids: readonly string[]): Component[] {
  return ids.map((id) => component(id));
}
