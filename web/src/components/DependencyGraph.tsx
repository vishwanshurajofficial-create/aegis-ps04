import { useEffect, useRef, type ReactNode } from "react";
import cytoscape, { type Core } from "cytoscape";
import type { Component, Dependency, RiskLevel } from "../types.js";

export interface GraphHighlight {
  readonly rootId: string;
  readonly entries: readonly {
    readonly componentId: string;
    readonly risk: RiskLevel;
    readonly componentIds: readonly string[];
    readonly edgeIds: readonly string[];
  }[];
}

export interface GraphFilters {
  readonly domain: string;
  readonly strength: string;
  readonly evidence: string;
  readonly showLabels: boolean;
}

export interface Selection {
  readonly kind: "component" | "edge";
  readonly id: string;
}

interface DependencyGraphProps {
  components: readonly Component[];
  dependencies: readonly Dependency[];
  highlight?: GraphHighlight | null | undefined;
  filters: GraphFilters;
  selection?: Selection | null | undefined;
  onSelect?: ((selection: Selection | null) => void) | undefined;
}

const RANK: Record<RiskLevel, number> = { Uncertain: 1, Degraded: 2, High: 3 };

function labelOf(component: Component): string {
  return component.component_id + "\n" + component.name;
}

function elementsOf(components: readonly Component[], dependencies: readonly Dependency[]): cytoscape.ElementDefinition[] {
  const nodes = components.map((component) => ({
    group: "nodes" as const,
    data: { id: component.component_id, label: labelOf(component), domain: component.domain },
  }));
  // Parallel edges keep identity; curve offsets separate them visually.
  const pairCount = new Map<string, number>();
  const edges = dependencies.map((dependency) => {
    const pairKey = dependency.provider_id + ">" + dependency.consumer_id;
    const index = pairCount.get(pairKey) ?? 0;
    pairCount.set(pairKey, index + 1);
    const offset = (index % 2 === 0 ? 1 : -1) * (26 + Math.floor(index / 2) * 22);
    return {
      group: "edges" as const,
      data: {
        id: dependency.edge_id,
        source: dependency.provider_id,
        target: dependency.consumer_id,
        label: dependency.edge_id,
        strength: dependency.strength ?? "Unknown",
        evidence: dependency.evidence ?? "Inferred",
        curve: String(offset),
      },
    };
  });
  return [...nodes, ...edges];
}

/**
 * 2D dependency graph. Direction is provider -> consumer
 * (source = provider_id, target = consumer_id), matching R1.
 */
export function DependencyGraph({ components, dependencies, highlight, filters, selection, onSelect }: DependencyGraphProps): ReactNode {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const cy = cytoscape({
      container,
      elements: elementsOf(components, dependencies),
      style: [
        {
          selector: "node",
          style: {
            "shape": "round-rectangle",
            "background-color": "#22282d",
            "border-color": "#3b454c",
            "border-width": 1.5,
            "label": "data(label)",
            "color": "#e9edf0",
            "font-size": "9",
            "font-family": "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
            "text-valign": "center",
            "text-wrap": "wrap",
            "text-max-width": "92",
            "width": "68",
            "height": "40",
          },
        },
        {
          selector: "edge",
          style: {
            "width": 1.6,
            "line-color": "#3b454c",
            "target-arrow-color": "#3b454c",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            "control-point-distances": "data(curve)",
            "label": "data(label)",
            "font-size": "8",
            "color": "#8a949c",
            "text-rotation": "autorotate",
            "text-background-color": "#15181b",
            "text-background-opacity": 0.85,
            "text-background-padding": "2",
          },
        },
        { selector: ".labels-off", style: { "label": "" } },
        { selector: ".filtered-out", style: { "opacity": 0.07 } },
        { selector: ".dimmed", style: { "opacity": 0.22 } },
        { selector: "node.root", style: { "border-color": "#39c9c2", "border-width": 3, "background-color": "#123c3a" } },
        { selector: "node.impacted-high", style: { "border-color": "#f2656b", "border-width": 2.5, "background-color": "#3a2226" } },
        { selector: "node.impacted-degraded", style: { "border-color": "#e0a24c", "border-width": 2.5, "background-color": "#39301f" } },
        { selector: "node.impacted-uncertain", style: { "border-color": "#9487e0", "border-width": 2.5, "background-color": "#2b2740" } },
        { selector: "edge.path-high", style: { "line-color": "#f2656b", "target-arrow-color": "#f2656b", "width": 2.6 } },
        { selector: "edge.path-degraded", style: { "line-color": "#e0a24c", "target-arrow-color": "#e0a24c", "width": 2.6 } },
        { selector: "edge.path-uncertain", style: { "line-color": "#9487e0", "target-arrow-color": "#9487e0", "width": 2.6 } },
        { selector: "node:selected", style: { "border-color": "#39c9c2", "border-width": 3 } },
        { selector: "edge:selected", style: { "line-color": "#39c9c2", "target-arrow-color": "#39c9c2" } },
      ],
      layout: { name: "cose", animate: false, nodeRepulsion: 5200, idealEdgeLength: 120, padding: 30 },
    });
    cy.on("tap", (event) => {
      const target = event.target;
      if (target === cy) {
        selectRef.current?.(null);
        return;
      }
      if (target.isNode()) selectRef.current?.({ kind: "component", id: target.id() });
      else if (target.isEdge()) selectRef.current?.({ kind: "edge", id: target.id() });
    });
    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [components, dependencies]);

  // Highlight impact paths without rebuilding the graph. Purposeful motion lives
  // in the surrounding panels (fade-swap); the graph itself stays still under reduced motion.
  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.batch(() => {
      cy.elements().removeClass("root impacted-high impacted-degraded impacted-uncertain path-high path-degraded path-uncertain dimmed");
      if (highlight == null) return;
      cy.getElementById(highlight.rootId).addClass("root");
      const bestRisk = new Map<string, RiskLevel>();
      const bestEdgeRisk = new Map<string, RiskLevel>();
      for (const entry of highlight.entries) {
        const previous = bestRisk.get(entry.componentId);
        if (previous === undefined || RANK[entry.risk] > RANK[previous]) bestRisk.set(entry.componentId, entry.risk);
        for (const edgeId of entry.edgeIds) {
          const previousEdge = bestEdgeRisk.get(edgeId);
          if (previousEdge === undefined || RANK[entry.risk] > RANK[previousEdge]) bestEdgeRisk.set(edgeId, entry.risk);
        }
      }
      for (const [componentId, risk] of bestRisk) {
        cy.getElementById(componentId).addClass("impacted-" + risk.toLowerCase());
      }
      for (const [edgeId, risk] of bestEdgeRisk) {
        cy.getElementById(edgeId).addClass("path-" + risk.toLowerCase());
      }
      cy.elements().not(".root, .impacted-high, .impacted-degraded, .impacted-uncertain, .path-high, .path-degraded, .path-uncertain").addClass("dimmed");
    });
  }, [highlight]);

  // Filters fade non-matching elements; the dataset is never changed.
  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.batch(() => {
      cy.nodes().forEach((node) => {
        const matches = filters.domain === "" || node.data("domain") === filters.domain;
        node.toggleClass("filtered-out", !matches);
      });
      cy.edges().forEach((edge) => {
        const matchesStrength = filters.strength === "" || edge.data("strength") === filters.strength;
        const matchesEvidence = filters.evidence === "" || edge.data("evidence") === filters.evidence;
        edge.toggleClass("filtered-out", !(matchesStrength && matchesEvidence));
      });
      cy.elements().toggleClass("labels-off", !filters.showLabels);
    });
  }, [filters]);

  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.elements().unselect();
    if (selection != null) {
      const element = cy.getElementById(selection.id);
      element.select();
    }
  }, [selection]);

  return (
    <div className="graph-frame">
      <div className="toolbar" style={{ margin: 0, padding: "8px 12px", borderBottom: "1px solid var(--line)" }}>
        <button type="button" onClick={() => cyRef.current?.fit()}>Fit graph</button>
        <button type="button" onClick={() => cyRef.current?.zoom(Math.min((cyRef.current.zoom() ?? 1) * 1.25, 4))}>Zoom in</button>
        <button type="button" onClick={() => cyRef.current?.zoom(Math.max((cyRef.current.zoom() ?? 1) / 1.25, 0.1))}>Zoom out</button>
        <button
          type="button"
          onClick={() => {
            const cy = cyRef.current;
            if (cy === null) return;
            cy.elements().removeClass("root impacted-high impacted-degraded impacted-uncertain path-high path-degraded path-uncertain dimmed");
            cy.elements().unselect();
            cy.layout({ name: "cose", animate: false, nodeRepulsion: 5200, idealEdgeLength: 120, padding: 30 }).run();
            cy.fit();
          }}
        >
          Reset view
        </button>
        <span className="grow" />
        <span style={{ color: "var(--ink-muted)", fontSize: 11.5 }}>Arrows point provider → consumer (R1)</span>
      </div>
      <div ref={containerRef} className="graph-canvas" role="img" aria-label="Dependency graph of the declared architecture" />
    </div>
  );
}
