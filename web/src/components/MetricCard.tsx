import type { ReactNode } from "react";

export function MetricCard({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }): ReactNode {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {note === undefined ? null : <div className="metric-note">{note}</div>}
    </div>
  );
}
