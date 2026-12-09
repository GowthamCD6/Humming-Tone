import { normalizeUrl } from "./urls.js";

export function formatRobots(policy = {}) {
  const index = policy.index !== false;
  const follow = policy.follow !== false;
  const tokens = [index ? "index" : "noindex", follow ? "follow" : "nofollow"];

  if (policy.noarchive) tokens.push("noarchive");
  if (policy.nosnippet) tokens.push("nosnippet");
  if (policy.noimageindex) tokens.push("noimageindex");
  if (typeof policy.maxSnippet === "number") {
    tokens.push(`max-snippet:${policy.maxSnippet}`);
  }
  if (policy.maxImagePreview) {
    tokens.push(`max-image-preview:${policy.maxImagePreview}`);
  }

  return tokens.join(",");
}

export function buildRobotsTxt(config, options = {}) {
  const environment = options.environment || "production";
  const envPolicy = config.environments?.[environment];
  const isIndexableEnv = envPolicy ? envPolicy.indexable !== false : environment === "production";

  if (!isIndexableEnv) {
    return [
      "# Non-production environment: disallow crawling",
      "User-agent: *",
      "Disallow: /",
      "",
    ].join("\n");
  }

  const lines = ["User-agent: *"];
  const disallowList = Array.isArray(config.robots?.disallow) ? config.robots.disallow : [];
  const allowList = Array.isArray(config.robots?.allow) ? config.robots.allow : ["/"];

  for (const rule of disallowList) {
    if (rule && typeof rule === "string") {
      lines.push(`Disallow: ${rule.trim()}`);
    }
  }
  for (const rule of allowList) {
    if (rule && typeof rule === "string") {
      lines.push(`Allow: ${rule.trim()}`);
    }
  }

  if (config.sitemap?.enabled !== false && config.robots?.sitemapPath) {
    const sitemapUrl = normalizeUrl(config.robots.sitemapPath, {
      siteUrl: config.siteUrl,
      preferredHost: config.preferredHost,
      trailingSlash: false,
    });
    lines.push("");
    lines.push(`Sitemap: ${sitemapUrl}`);
  }

  lines.push("");
  return lines.join("\n");
}
