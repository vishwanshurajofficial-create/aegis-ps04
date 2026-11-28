import type { ReactNode } from "react";

export function DetailPanel({ title, children, onClose }: { title: ReactNode; children: ReactNode; onClose?: () => void }): ReactNode {
  return (
    <aside className="detail-panel" aria-label="Detail panel">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>{title}</h2>
        {onClose === undefined ? null : (
          <button type="button" className="subtle" onClick={onClose} aria-label="Close detail panel">Close</button>
        )}
      </div>
      {children}
    </aside>
  );
}

export function KeyValue({ items }: { items: readonly { label: string; value: ReactNode }[] }): ReactNode {
  return (
    <dl className="kv">
      {items.map((item) => (
        <div key={item.label} style={{ display: "contents" }}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
