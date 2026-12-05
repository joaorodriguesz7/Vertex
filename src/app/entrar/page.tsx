import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getOptionalSession, isAuthConfigured } from "@/server/auth/auth";
import { isDevDiagnosticsEnabled } from "@/server/security/diagnostics";
import { AuthForm } from "@/modules/workspaces/ui/auth-form";

export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const configured = isAuthConfigured();
  if (configured) {
    const user = await getOptionalSession(await headers());
    if (user) {
      redirect("/workspaces");
    }
  }
  return (
    <AuthForm
      mode="sign-in"
      authConfigured={configured}
      showDevDiagnostics={isDevDiagnosticsEnabled()}
    />
  );
}
