import { useEffect, useState, type ReactNode } from "react";
import type { DatasetStatus } from "../types.js";

export const NAV_ITEMS = [
  { key: "command-center", label: "Command Center", hint: "01" },
  { key: "architecture", label: "Architecture Explorer", hint: "02" },
  { key: "simulator", label: "Change Simulator", hint: "03" },
  { key: "intelligence", label: "Intelligence Explorer", hint: "04" },
  { key: "uncertainty", label: "Uncertainty Frontier", hint: "05" },
  { key: "scenarios", label: "Scenario Laboratory", hint: "06" },
  { key: "proof", label: "Change Proof Studio", hint: "07" },
  { key: "benchmark", label: "Benchmark Console", hint: "08" },
] as const;

export type NavKey = (typeof NAV_ITEMS)[number]["key"];

function routeFromHash(): NavKey {
  const hash = window.location.hash.replace(/^#\/?/, "");
  return NAV_ITEMS.some((item) => item.key === hash) ? (hash as NavKey) : "command-center";
}

export function useNavRoute(): [NavKey, (key: NavKey) => void] {
  const [route, setRoute] = useState<NavKey>(routeFromHash);
  useEffect(() => {
    const onHashChange = (): void => setRoute(routeFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  return [route, (key) => { window.location.hash = "/" + key; }];
}

interface AppShellProps {
  route: NavKey;
  status: DatasetStatus;
  children: ReactNode;
  onImportFile: (file: File) => void;
  importing: boolean;
  importMessage: string | null;
}

export function AppShell({ route, status, children, onImportFile, importing, importMessage }: AppShellProps): ReactNode {
  const current = NAV_ITEMS.find((item) => item.key === route);
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Primary">
        <div className="brand">
          <div className="brand-name">AEGIS</div>
          <div className="brand-tag">Understand the impact before the change.<br />Pre-change engineering intelligence.</div>
        </div>
        <div className="nav">
          {NAV_ITEMS.map((item) => (
            <a key={item.key} href={"#/" + item.key} aria-current={item.key === route ? "page" : undefined}>
              {item.label}
              <span className="nav-key">{item.hint}</span>
            </a>
          ))}
        </div>
        <div style={{ marginTop: "auto", padding: 14, borderTop: "1px solid var(--line)" }}>
          <label className="form-field" style={{ fontSize: 11.5 }}>
            Workbook
            <input
              type="file"
              accept=".xlsx"
              aria-label="Import participant workbook"
              disabled={importing}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file !== undefined) onImportFile(file);
                event.target.value = "";
              }}
            />
          </label>
          {importMessage === null ? null : <p className="hint" style={{ marginTop: 6 }}>{importMessage}</p>}
        </div>
      </nav>
      <div className="main">
        <header className="topbar">
          <span className="page-title">{current?.label ?? "AEGIS"}</span>
          <span className="spacer" />
          <span className="dataset-chip">
            {status.loaded
              ? (status.sourceName ?? "dataset") + " · " + (status.counts?.components ?? 0) + " components · " + (status.counts?.dependencies ?? 0) + " dependencies"
              : "No dataset loaded"}
          </span>
          <span className="env-chip">SIMULATED ENTERPRISE DATA · LOCAL ENVIRONMENT</span>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
