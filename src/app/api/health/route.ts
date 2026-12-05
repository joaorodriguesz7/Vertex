import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/server/db/client";
import { isAuthConfigured } from "@/server/auth/auth";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "vertex",
      phase: "foundation",
      capabilities: {
        databaseConfigured: isDatabaseConfigured(),
        authConfigured: isAuthConfigured(),
        blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
        aiConfigured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()),
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "cache-control": "no-store" },
    },
  );
}
