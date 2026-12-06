import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DatabaseNotConfiguredError } from "@/server/db/client";

export type AppErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly details?: Record<string, string[]>;
  readonly meta?: Record<string, unknown>;

  constructor(
    status: number,
    code: AppErrorCode,
    message: string,
    details?: Record<string, string[]>,
    meta?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.meta = meta;
  }
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "BAD_REQUEST", "Corpo JSON inválido ou malformado.");
  }
}

export function createRequestId(request?: Request): string {
  const incoming = request?.headers.get("x-request-id")?.trim();
  if (incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return randomUUID();
}

export function formatZodError(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_root";
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }
  return fieldErrors;
}

export function toErrorResponse(error: unknown, requestId: string): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          ...(error.meta ? { meta: error.meta } : {}),
          requestId,
        },
      },
      { status: error.status, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "BAD_REQUEST" satisfies AppErrorCode,
          message: "Dados inválidos na requisição.",
          details: formatZodError(error),
          requestId,
        },
      },
      { status: 400, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  }

  if (error instanceof DatabaseNotConfiguredError) {
    return NextResponse.json(
      {
        error: {
          code: "SERVICE_UNAVAILABLE" satisfies AppErrorCode,
          message: "Serviço de banco de dados ainda não configurado neste ambiente.",
          requestId,
        },
      },
      { status: 503, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR" satisfies AppErrorCode,
        message: "Erro interno ao processar a solicitação.",
        requestId,
      },
    },
    { status: 500, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
  );
}
