import type { ReactNode } from "react";

export function LoadingState({ label = "Loading" }: { label?: string }): ReactNode {
  return (
    <div className="state-block" role="status" aria-live="polite">
      <h3>{label}</h3>
      <p>Requesting deterministic results from the local AEGIS engine.</p>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }): ReactNode {
  return (
    <div className="state-block">
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }): ReactNode {
  return (
    <div className="state-block" role="alert">
      <h3>Something did not load</h3>
      <p>{message}</p>
      {onRetry === undefined ? null : <button type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}
