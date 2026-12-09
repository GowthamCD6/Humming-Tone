import { normalizeUrl } from "./urls.js";

export function resolveCanonical(pageUrl, route = {}, config = {}) {
  const issues = [];
  const policy = {
    siteUrl: config.siteUrl,
    preferredHost: config.preferredHost,
    trailingSlash: Boolean(config.trailingSlash),
    allowedQueryParams: config.canonicalQueryAllowlist || [],
  };

  const rawTarget = route.canonical || pageUrl;
  const canonical = normalizeUrl(rawTarget, policy);
  const canonicalParsed = new URL(canonical);
  const siteParsed = new URL(config.siteUrl);

  if (canonicalParsed.hostname.toLowerCase() !== siteParsed.hostname.toLowerCase()) {
    issues.push({
      ruleId: "CANONICAL_CONFLICT",
      severity: "high",
      checkType: "deterministic",
      url: canonical,
      message: `Canonical points to a different domain (${canonicalParsed.hostname}) than configured origin (${siteParsed.hostname}).`,
      recommendation: "Verify cross-domain canonical intent or align canonical host with config.siteUrl.",
      status: "warn",
      evidence: canonical,
    });
  }

  if (route.redirectTarget) {
    const normalizedRedirect = normalizeUrl(route.redirectTarget, policy);
    if (normalizedRedirect !== canonical) {
      issues.push({
        ruleId: "CANONICAL_CONFLICT",
        severity: "critical",
        checkType: "deterministic",
        url: canonical,
        message: "Canonical target differs from HTTP redirect destination.",
        recommendation: "Point canonical and links directly to the final destination URL.",
        status: "fail",
        evidence: `canonical=${canonical}; redirectTarget=${normalizedRedirect}`,
      });
    }
  }

  if (route.sitemapUrl) {
    const normalizedSitemapUrl = normalizeUrl(route.sitemapUrl, policy);
    if (normalizedSitemapUrl !== canonical) {
      issues.push({
        ruleId: "CANONICAL_CONFLICT",
        severity: "critical",
        checkType: "deterministic",
        url: canonical,
        message: "Canonical URL does not match listed sitemap URL.",
        recommendation: "Include only final canonical URLs in sitemap.xml.",
        status: "fail",
        evidence: `canonical=${canonical}; sitemapUrl=${normalizedSitemapUrl}`,
      });
    }
  }

  return { canonical, issues };
}
