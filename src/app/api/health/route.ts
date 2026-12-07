import { NextResponse } from "next/server";
import { checkDatabaseConnectivity, isDatabaseConfigured } from "@/server/db/client";
import { isAuthConfigured } from "@/server/auth/auth";
import { getAiRuntimeStatus } from "@/server/ai/provider";
import { isLocalTestModeAllowed } from "@/server/security/diagnostics";
import { isVercelBlobConfigured } from "@/server/storage/private-blob";

export const dynamic = "force-dynamic";

export async function GET() {
  const showCapabilities = isLocalTestModeAllowed();

  if (!showCapabilities) {
    const databaseReachable = isDatabaseConfigured() ? await checkDatabaseConnectivity() : false;
    return NextResponse.json(
      {
        status: databaseReachable ? "ok" : "degraded",
        service: "vertex",
        databaseReachable,
        timestamp: new Date().toISOString(),
      },
      {
        status: databaseReachable ? 200 : 503,
        headers: { "cache-control": "no-store" },
      },
    );
  }

  const databaseConfigured = isDatabaseConfigured();
  const databaseReachable = databaseConfigured ? await checkDatabaseConnectivity() : false;
  const aiStatus = getAiRuntimeStatus();

  return NextResponse.json(
    {
      status: databaseConfigured && !databaseReachable ? "degraded" : "ok",
      service: "vertex",
      phase: "spatial-intelligence",
      capabilities: {
        databaseConfigured,
        databaseReachable,
        authConfigured: isAuthConfigured(),
        authReady: isAuthConfigured() && databaseReachable,
        blobConfigured: isVercelBlobConfigured(),
        aiConfigured: aiStatus.generationAvailable,
        embeddingsConfigured: aiStatus.embeddingsAvailable,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "cache-control": "no-store" },
    },
  );
}
