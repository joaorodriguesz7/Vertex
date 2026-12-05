export interface SecurityLogEvent {
  requestId: string;
  action: string;
  status: number;
  latencyMs: number;
  workspaceId?: string;
  userId?: string;
  code?: string;
}

/**
 * Logger estruturado mínimo conforme docs/SECURITY.md:
 * registra apenas IDs, ação, status e latência — nunca conteúdo, senhas, prompts ou segredos.
 */
export function logServerEvent(event: SecurityLogEvent): void {
  const payload = {
    ts: new Date().toISOString(),
    requestId: event.requestId,
    action: event.action,
    status: event.status,
    latencyMs: Math.round(event.latencyMs),
    ...(event.workspaceId ? { workspaceId: event.workspaceId } : {}),
    ...(event.userId ? { userId: event.userId } : {}),
    ...(event.code ? { code: event.code } : {}),
  };

  if (event.status >= 500) {
    console.error(JSON.stringify(payload));
  } else if (process.env.NODE_ENV !== "test") {
    console.info(JSON.stringify(payload));
  }
}
