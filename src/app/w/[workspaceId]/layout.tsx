import { notFound, redirect } from "next/navigation";
import { isAuthConfigured } from "@/server/auth/auth";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { AppShell } from "@/design-system/patterns/app-shell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  if (!isAuthConfigured()) {
    redirect("/workspaces");
  }

  const user = await getCachedSession();
  if (!user) {
    redirect("/entrar");
  }

  const { workspaceId } = await params;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) {
    notFound();
  }

  const { workspace } = ctx;

  return (
    <AppShell
      workspace={{ id: workspace.id, name: workspace.name, role: workspace.role }}
      userName={user.name}
    >
      {children}
    </AppShell>
  );
}
