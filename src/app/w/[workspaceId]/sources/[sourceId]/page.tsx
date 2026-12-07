import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { getWorkspaceSourceDetail } from "@/modules/sources/application/sources-service";
import { SourceReaderView } from "@/modules/sources/ui/source-reader-view";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

export default async function SourceReaderPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string; sourceId: string }>;
  searchParams: Promise<{ chunk?: string; page?: string; from?: string; conversationId?: string }>;
}) {
  const user = await getCachedSession();
  if (!user) redirect("/entrar");

  const { workspaceId, sourceId } = await params;
  const sp = await searchParams;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) notFound();

  const db = getDb();
  let detail;
  try {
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
      returnConversationId={
        sp.from === "intelligence" && sp.conversationId && UUID_REGEX.test(sp.conversationId)
          ? sp.conversationId
          : undefined
      }
    />
  );
}
