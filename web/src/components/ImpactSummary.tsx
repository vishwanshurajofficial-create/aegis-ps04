import type { ReactNode } from "react";
import type { ChangeImpactResult } from "../types.js";
import { MetricCard } from "./MetricCard.js";
import { RiskBadge } from "./badges.js";

export function ImpactSummary({ result }: { result: ChangeImpactResult }): ReactNode {
  return (
    <div className="stack">
      <div className="impact-summary">
        <MetricCard
          label="Changed component"
          value={<span className="mono">{result.root.componentId}</span>}
          note={<RiskBadge risk="High" />}
        />
        <MetricCard label="Total affected" value={result.summary.totalAffected} note="Root excluded" />
        <MetricCard label="High" value={result.summary.high} />
        <MetricCard label="Degraded" value={result.summary.degraded} />
        <MetricCard label="Uncertain" value={result.summary.uncertain} />
        <MetricCard label="Max propagation depth" value={result.summary.maxHopCount} note="Hops from the root" />
      </div>
    </div>
  );
}
