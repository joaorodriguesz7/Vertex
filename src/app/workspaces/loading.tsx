export default function WorkspacesLoading() {
  return (
    <div className="min-h-dvh bg-bg text-fg" role="status" aria-label="Carregando workspaces">
      <div className="flex h-16 items-center justify-between border-b border-border-subtle px-4 sm:px-6">
        <div className="h-5 w-24 animate-pulse rounded bg-surface-muted" />
        <div className="h-8 w-20 animate-pulse rounded-[var(--radius-control)] bg-surface-muted" />
      </div>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <div className="h-7 w-48 animate-pulse rounded bg-surface-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-surface-muted/70" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
