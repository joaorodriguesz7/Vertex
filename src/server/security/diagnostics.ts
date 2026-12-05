import os from "node:os";
import path from "node:path";

/**
 * Controla quando detalhes técnicos de configuração de ambiente podem ser exibidos.
 * Em produção, mensagens técnicas nunca devem ser expostas ao usuário final.
 */
export function isDevDiagnosticsEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

/**
 * Identifica se a aplicação está configurada estritamente em loopback local (localhost/127.0.0.1)
 * e fora da Vercel — único contexto onde flags de E2E local são permitidas com `next start`.
 */
export function isLocalLoopbackOrigin(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL === "true") {
    return false;
  }
  const rawUrl = process.env.BETTER_AUTH_URL?.trim();
  if (!rawUrl) {
    return process.env.NODE_ENV !== "production";
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function isLocalTestModeAllowed(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL === "true") {
    return false;
  }
  return process.env.NODE_ENV !== "production" || isLocalLoopbackOrigin();
}

export function isSafeLocalBlobDir(dirPath: string): boolean {
  const resolved = path.resolve(/* turbopackIgnore: true */ dirPath);
  const tmpRoot = path.resolve(/* turbopackIgnore: true */ os.tmpdir());
  const cwdRoot = path.resolve(/* turbopackIgnore: true */ process.cwd());
  return (
    resolved === tmpRoot ||
    resolved.startsWith(tmpRoot + path.sep) ||
    resolved === cwdRoot ||
    resolved.startsWith(cwdRoot + path.sep)
  );
}

export function formatUserSafeMessage(userMessage: string, devDetails: string): string {
  return isDevDiagnosticsEnabled() ? `${userMessage} [Dev: ${devDetails}]` : userMessage;
}
