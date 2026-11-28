import type { ReactNode } from "react";

export function GraphLegend(): ReactNode {
  return (
    <div className="legend" aria-label="Graph legend">
      <span className="swatch"><span className="dot" style={{ background: "#39c9c2" }} /> Changed root component</span>
      <span className="swatch"><span className="dot" style={{ background: "#f2656b" }} /> High impact</span>
      <span className="swatch"><span className="dot" style={{ background: "#e0a24c" }} /> Degraded impact</span>
      <span className="swatch"><span className="dot" style={{ background: "#9487e0" }} /> Uncertain impact</span>
      <span className="swatch"><span className="line" style={{ borderColor: "#f2656b" }} /> High-risk path</span>
      <span className="swatch"><span className="line" style={{ borderColor: "#e0a24c" }} /> Degraded path</span>
      <span className="swatch"><span className="line" style={{ borderColor: "#9487e0" }} /> Uncertain path</span>
      <span className="swatch"><span className="line" style={{ borderColor: "#3b454c" }} /> Declared dependency</span>
    </div>
  );
}
