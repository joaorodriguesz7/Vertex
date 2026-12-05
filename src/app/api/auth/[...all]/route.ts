import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAuthConfigured } from "@/server/auth/auth";
import { formatUserSafeMessage } from "@/server/security/diagnostics";
import { createRequestId, toErrorResponse, AppError } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";

async function handleAuth(request: Request, method: "GET" | "POST") {
  const requestId = createRequestId(request);
  try {
    if (method === "POST") {
      assertSameOrigin(request);
    }
    if (!isAuthConfigured()) {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        formatUserSafeMessage(
          "Serviço de autenticação temporariamente indisponível.",
          "configure DATABASE_URL e BETTER_AUTH_SECRET em .env.local",
        ),
      );
    }
    const handler = toNextJsHandler(getAuth());
    return method === "GET" ? await handler.GET(request) : await handler.POST(request);
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleAuth(request, "GET");
}

export async function POST(request: Request): Promise<Response> {
  return handleAuth(request, "POST");
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204 });
}
