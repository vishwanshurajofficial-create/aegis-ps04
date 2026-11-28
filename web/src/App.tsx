import { useCallback, useState, type ReactNode } from "react";
import { AppShell, useNavRoute } from "./components/AppShell.js";
import { WorkspaceProvider, useWorkspace } from "./data.js";
import { CommandCenter } from "./pages/CommandCenter.js";
import { ArchitectureExplorer } from "./pages/ArchitectureExplorer.js";
import { ChangeSimulator } from "./pages/ChangeSimulator.js";
import { IntelligenceExplorer } from "./pages/IntelligenceExplorer.js";
import { UncertaintyFrontier } from "./pages/UncertaintyFrontier.js";
import { ScenarioLab } from "./pages/ScenarioLab.js";
import { ChangeProofStudio } from "./pages/ChangeProofStudio.js";
import { BenchmarkConsole } from "./pages/BenchmarkConsole.js";
import { EmptyState } from "./components/states.js";

function Routes(): ReactNode {
  const [route, setRoute] = useNavRoute();
  const workspace = useWorkspace();

  // Cross-page handoff: selecting a change in one screen opens it in another.
  const [selectedChangeId, setSelectedChangeId] = useState<string | null>(null);
  const [focusComponentId, setFocusComponentId] = useState<string | null>(null);

  const openChange = useCallback((changeId: string, target: "simulator" | "proof" | "uncertainty") => {
    setSelectedChangeId(changeId);
    setRoute(target);
  }, [setRoute]);

  const openComponent = useCallback((componentId: string) => {
    setFocusComponentId(componentId);
    setRoute("architecture");
  }, [setRoute]);

  if (!workspace.status.loaded && !workspace.loading) {
    return (
      <AppShell
        route={route}
        status={workspace.status}
        onImportFile={workspace.importFile}
        importing={workspace.importing}
        importMessage={workspace.importMessage}
      >
        <EmptyState
          title="Load the participant workbook to begin"
          action={
            <label className="form-field" style={{ maxWidth: 320, margin: "0 auto" }}>
              Choose PS04_Before_It_Breaks.xlsx
              <input
                type="file"
                accept=".xlsx"
                aria-label="Import participant workbook"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file !== undefined) workspace.importFile(file);
                }}
              />
            </label>
          }
        >
          AEGIS analyzes the supplied workbook locally. Nothing is uploaded, and no statistics are shown
          before a validated dataset is loaded. You can also start the application with
          <code> npm run app -- --workbook /path/to/PS04_Before_It_Breaks.xlsx</code>.
        </EmptyState>
      </AppShell>
    );
  }

  return (
    <AppShell
      route={route}
      status={workspace.status}
      onImportFile={workspace.importFile}
      importing={workspace.importing}
      importMessage={workspace.importMessage}
    >
      {route === "command-center" ? <CommandCenter openChange={openChange} /> : null}
      {route === "architecture" ? <ArchitectureExplorer focusComponentId={focusComponentId} /> : null}
      {route === "simulator" ? <ChangeSimulator selectedChangeId={selectedChangeId} onSelectChange={setSelectedChangeId} openComponent={openComponent} /> : null}
      {route === "intelligence" ? <IntelligenceExplorer openComponent={openComponent} /> : null}
      {route === "uncertainty" ? <UncertaintyFrontier selectedChangeId={selectedChangeId} onSelectChange={setSelectedChangeId} /> : null}
      {route === "scenarios" ? <ScenarioLab selectedChangeId={selectedChangeId} onSelectChange={setSelectedChangeId} /> : null}
      {route === "proof" ? <ChangeProofStudio selectedChangeId={selectedChangeId} onSelectChange={setSelectedChangeId} /> : null}
      {route === "benchmark" ? <BenchmarkConsole /> : null}
    </AppShell>
  );
}

export function App(): ReactNode {
  return (
    <WorkspaceProvider>
      <Routes />
    </WorkspaceProvider>
  );
}
