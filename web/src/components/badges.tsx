import type { ReactNode } from "react";

const RISK_CLASS: Record<string, string> = { High: "high", Degraded: "degraded", Uncertain: "uncertain" };

/** Status colors are always paired with their textual label; color alone never carries meaning. */
export function RiskBadge({ risk }: { risk: string }): ReactNode {
  return <span className={"badge " + (RISK_CLASS[risk] ?? "neutral")}>{risk}</span>;
}

const STATUS_TEXT: Record<string, string> = {
  DECLARED_AND_OBSERVED: "Declared and observed",
  DECLARED_NOT_OBSERVED_IN_SAMPLE: "Declared, not observed in sample",
  OBSERVED_NOT_DECLARED: "Observed, not declared",
};

const STATUS_CLASS: Record<string, string> = {
  DECLARED_AND_OBSERVED: "confirmed",
  DECLARED_NOT_OBSERVED_IN_SAMPLE: "neutral",
  OBSERVED_NOT_DECLARED: "degraded",
};

export function StatusBadge({ status }: { status: string }): ReactNode {
  return <span className={"badge " + (STATUS_CLASS[status] ?? "neutral")}>{STATUS_TEXT[status] ?? status}</span>;
}

export function Tag({ children }: { children: ReactNode }): ReactNode {
  return <span className="badge neutral">{children}</span>;
}
