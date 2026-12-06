export default function WorkspaceModuleLoading() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6"
      role="status"
      aria-label="Carregando módulo do workspace"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="h-4 w-28 animate-pulse rounded bg-surface-muted" />
          <div className="h-7 w-56 animate-pulse rounded bg-surface-muted" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-surface-muted/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 animate-pulse rounded-[var(--radius-control)] bg-surface-muted" />
          <div className="h-9 w-28 animate-pulse rounded-[var(--radius-control)] bg-surface-muted" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-40 animate-pulse rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5"
          />
        ))}
      </div>
    </div>
  );
}
