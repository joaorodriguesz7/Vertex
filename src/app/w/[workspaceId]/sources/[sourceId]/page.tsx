import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { getWorkspaceSourceDetail } from "@/modules/sources/application/sources-service";
import { SourceReaderView } from "@/modules/sources/ui/source-reader-view";

export const dynamic = "force-dynamic";

export default async function SourceReaderPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string; sourceId: string }>;
  searchParams: Promise<{ chunk?: string; page?: string; from?: string }>;
}) {
  const user = await getOptionalSession(await headers());
  if (!user) redirect("/entrar");

  const { workspaceId, sourceId } = await params;
  const sp = await searchParams;
  const db = getDb();

  let detail;
  try {
    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requestId: createRequestId(),
    });
    detail = await getWorkspaceSourceDetail(db, { workspaceId, sourceId });
  } catch {
    notFound();
  }

  const parsedPage = sp.page ? Number.parseInt(sp.page, 10) : 1;

  return (
    <SourceReaderView
      workspaceId={workspaceId}
      source={detail.source}
      chunks={detail.chunks}
      initialChunkId={sp.chunk}
      initialPage={Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1}
      openedFromGraph={sp.from === "graph"}
    />
  );
}
