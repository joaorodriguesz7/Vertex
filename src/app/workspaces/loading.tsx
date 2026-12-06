import { Skeleton } from "@/design-system/primitives/states";

export default function WorkspacesLoading() {
  return (
    <div className="min-h-dvh bg-bg text-fg" role="status" aria-label="Carregando workspaces">
      <div className="flex h-16 items-center justify-between border-b border-border-subtle bg-surface/85 px-4 sm:px-6">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="vertex-card space-y-3 rounded-[var(--radius-panel)] p-5"
            >
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
