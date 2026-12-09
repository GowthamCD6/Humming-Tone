/**
 * Pure URL normalization and policy enforcement utilities.
 * Zero browser or framework dependencies.
 */

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
]);

function assertNoCredentials(parsedUrl, rawInput) {
  if (parsedUrl.username || parsedUrl.password) {
    throw new Error(`Credential-bearing URLs are forbidden in SEO policy: ${rawInput}`);
  }
}

export function isValidHttpUrl(input) {
  if (typeof input !== "string" || !input.trim()) return false;
  try {
    const parsed = new URL(input.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function normalizeUrl(input, policy = {}) {
  const {
    siteUrl,
    preferredHost,
    trailingSlash = false,
    allowedQueryParams = null,
    stripHash = true,
  } = policy;

  if (typeof input !== "string" || !input.trim()) {
    throw new Error("URL input must be a non-empty string.");
  }
  if (!siteUrl || typeof siteUrl !== "string") {
    throw new Error("policy.siteUrl is required for URL normalization.");
  }

  let base;
  try {
    base = new URL(siteUrl);
  } catch {
    throw new Error(`Invalid policy.siteUrl: ${siteUrl}`);
  }
  assertNoCredentials(base, siteUrl);

  const trimmed = input.trim();
  let parsed;
  try {
    parsed = new URL(trimmed, base.origin);
  } catch {
    throw new Error(`Malformed URL: ${input}`);
  }

  assertNoCredentials(parsed, input);

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported protocol "${parsed.protocol}" in URL: ${input}`);
  }

  // Enforce configured site origin scheme & preferred host if same-site or relative
  const isRelativeInput = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (isRelativeInput || parsed.hostname.toLowerCase() === base.hostname.toLowerCase()) {
    parsed.protocol = base.protocol;
    parsed.hostname = (preferredHost || base.hostname).toLowerCase();
    parsed.port = base.port;
  } else if (
    preferredHost &&
    parsed.hostname.toLowerCase().replace(/^www\./, "") ===
      preferredHost.toLowerCase().replace(/^www\./, "")
  ) {
    parsed.protocol = base.protocol;
    parsed.hostname = preferredHost.toLowerCase();
    parsed.port = base.port;
  }

  // Normalize path separators & trailing slash without touching root "/"
  let pathname = parsed.pathname.replace(/\/{2,}/g, "/");
  if (!pathname.startsWith("/")) {
    pathname = `/${pathname}`;
  }
  if (pathname.length > 1) {
    const hasFileExt = /\.[a-zA-Z0-9]{1,8}$/.test(pathname);
    if (trailingSlash && !hasFileExt && !pathname.endsWith("/")) {
      pathname = `${pathname}/`;
    } else if (!trailingSlash && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
  }
  parsed.pathname = pathname;

  // Query string normalization: preserve meaningful params, strip known tracking params
  const nextParams = new URLSearchParams();
  const sortedEntries = Array.from(parsed.searchParams.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  for (const [key, val] of sortedEntries) {
    const lowerKey = key.toLowerCase();
    if (TRACKING_PARAMS.has(lowerKey)) continue;
    if (Array.isArray(allowedQueryParams) && !allowedQueryParams.includes(key)) {
      continue;
    }
    nextParams.append(key, val);
  }
  const searchStr = nextParams.toString();
  parsed.search = searchStr ? `?${searchStr}` : "";

  if (stripHash) {
    parsed.hash = "";
  }

  return parsed.toString();
}
