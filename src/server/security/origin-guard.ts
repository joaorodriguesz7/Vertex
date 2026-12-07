import { AppError } from "./errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Proteção CSRF complementar via validação estrita de Origin (esquema + host) em mutações HTTP.
 */
export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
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

  const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";
  const requireHttps = isVercel || forwardedProto === "https";
  if (requireHttps && originUrl.protocol !== "https:") {
    throw new AppError(403, "FORBIDDEN", "Origem insegura não permitida.");
  }

  const allowedOrigins = new Set<string>();
  const allowedHosts = new Set<string>();

  if (host) {
    const normalizedHost = host.toLowerCase();
    allowedHosts.add(normalizedHost);
    if (forwardedProto === "https" || forwardedProto === "http") {
      allowedOrigins.add(`${forwardedProto}://${normalizedHost}`);
    } else if (isVercel) {
      allowedOrigins.add(`https://${normalizedHost}`);
    }
  }
  if (configuredBaseUrl) {
    try {
      const parsedBase = new URL(configuredBaseUrl);
      allowedHosts.add(parsedBase.host.toLowerCase());
      allowedOrigins.add(`${parsedBase.protocol}//${parsedBase.host.toLowerCase()}`);
    } catch {
      // ignora URL malformada em env
    }
  }

  // Fail-closed: se nenhum host/origem confiável foi resolvido, bloqueia mutação com Origin
  if (allowedHosts.size === 0) {
    throw new AppError(403, "FORBIDDEN", "Origem da requisição não pôde ser validada.");
  }

  const normalizedOrigin = `${originUrl.protocol}//${originUrl.host.toLowerCase()}`;
  const hostAllowed = allowedHosts.has(originUrl.host.toLowerCase());
  const exactOriginAllowed =
    allowedOrigins.size === 0 ? hostAllowed : allowedOrigins.has(normalizedOrigin) || (!requireHttps && hostAllowed);

  if (!hostAllowed || !exactOriginAllowed) {
    throw new AppError(403, "FORBIDDEN", "Origem da requisição não permitida.");
  }
}
