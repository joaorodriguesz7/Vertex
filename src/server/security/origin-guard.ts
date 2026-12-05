import { AppError } from "./errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Proteção CSRF complementar via validação de Origin/Host em mutações HTTP.
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const configuredBaseUrl = process.env.BETTER_AUTH_URL?.trim();

  if (!origin) {
    // Em produção, mutações via browser enviam Origin; ausência em fetch cross-site deve ser bloqueada.
    const secFetchSite = request.headers.get("sec-fetch-site");
    if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
      throw new AppError(403, "FORBIDDEN", "Origem da requisição não autorizada.");
    }
    return;
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new AppError(403, "FORBIDDEN", "Cabeçalho Origin inválido.");
  }

  const allowedHosts = new Set<string>();
  if (host) {
    allowedHosts.add(host.toLowerCase());
  }
  if (configuredBaseUrl) {
    try {
      allowedHosts.add(new URL(configuredBaseUrl).host.toLowerCase());
    } catch {
      // ignora URL malformada em env
    }
  }

  if (allowedHosts.size > 0 && !allowedHosts.has(originUrl.host.toLowerCase())) {
    throw new AppError(403, "FORBIDDEN", "Origem da requisição não permitida.");
  }
}
