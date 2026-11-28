import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api.js";
import type { Change, Component, DatasetStatus, Dependency } from "./types.js";

interface WorkspaceState {
  status: DatasetStatus;
  components: readonly Component[];
  dependencies: readonly Dependency[];
  changes: readonly Change[];
  version: number;
  loading: boolean;
  refresh: () => void;
  importFile: (file: File) => void;
  importing: boolean;
  importMessage: string | null;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }): ReactNode {
  const [status, setStatus] = useState<DatasetStatus>({
    loaded: false,
    sourceName: null,
    counts: null,
    validationPassed: false,
    rulesPresent: false,
    engineAvailable: false,
    errors: [],
  });
  const [components, setComponents] = useState<readonly Component[]>([]);
  const [dependencies, setDependencies] = useState<readonly Dependency[]>([]);
  const [changes, setChanges] = useState<readonly Change[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setLoading(true);
    void Promise.all([api.datasetStatus(), api.components(), api.dependencies(), api.changes()])
      .then(([nextStatus, nextComponents, nextDependencies, nextChanges]) => {
        setStatus(nextStatus);
        setComponents(nextComponents);
        setDependencies(nextDependencies);
        setChanges(nextChanges);
        setVersion((value) => value + 1);
      })
      .catch(() => {
        setStatus((current) => ({ ...current, loaded: false, engineAvailable: false }));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const importFile = useCallback((file: File) => {
    setImporting(true);
    setImportMessage(null);
    void api.importWorkbook(file)
      .then((result) => {
        if (result.accepted) {
          setImportMessage("Workbook accepted: " + (result.status.sourceName ?? file.name));
        } else {
          setImportMessage("Rejected: " + (result.errors[0]?.message ?? "invalid workbook"));
        }
      })
      .catch((error: unknown) => {
        setImportMessage("Rejected: " + (error instanceof Error ? error.message : "import failed"));
      })
      .finally(() => {
        setImporting(false);
        refresh();
      });
  }, [refresh]);

  const value = useMemo(
    () => ({ status, components, dependencies, changes, version, loading, refresh, importFile, importing, importMessage }),
    [status, components, dependencies, changes, version, loading, refresh, importFile, importing, importMessage],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceState {
  const value = useContext(WorkspaceContext);
  if (value === null) throw new Error("useWorkspace outside provider");
  return value;
}
