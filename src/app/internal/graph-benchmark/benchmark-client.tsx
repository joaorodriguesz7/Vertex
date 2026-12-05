"use client";

import * as React from "react";
import type { GraphSnapshot } from "@/modules/graph/domain/types";
import { VertexGraphWorkspace } from "@/modules/graph/ui/vertex-graph-workspace";

interface GraphBenchmarkClientProps {
  snapshot: GraphSnapshot;
}

export function GraphBenchmarkClient({ snapshot }: GraphBenchmarkClientProps) {
  const [mounted, setMounted] = React.useState(true);
  const [mountCount, setMountCount] = React.useState(1);

  React.useEffect(() => {
    const win = window as Window & {
      __VERTEX_BENCH_UNMOUNT__?: () => void;
      __VERTEX_BENCH_MOUNT__?: () => void;
    };
    win.__VERTEX_BENCH_UNMOUNT__ = () => setMounted(false);
    win.__VERTEX_BENCH_MOUNT__ = () => {
      setMountCount((c) => c + 1);
      setMounted(true);
    };
    return () => {
      delete win.__VERTEX_BENCH_UNMOUNT__;
      delete win.__VERTEX_BENCH_MOUNT__;
    };
  }, []);

  return (
    <main className="h-dvh w-screen overflow-hidden bg-graph-bg" data-mount-count={mountCount}>
      {mounted ? (
        <VertexGraphWorkspace
          key={mountCount}
          workspaceId={snapshot.workspaceId}
          initialSnapshot={snapshot}
          canEdit={false}
          benchmarkReadOnly
        />
      ) : (
        <div
          data-testid="bench-unmounted"
          className="flex h-full w-full items-center justify-center bg-graph-bg font-mono text-xs text-[#A8B9D3]"
        >
          unmounted
        </div>
      )}
    </main>
  );
}
