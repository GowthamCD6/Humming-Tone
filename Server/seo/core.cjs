/**
 * CommonJS mirror of @universal-seo/core utilities for Node 20 Server runtime.
 * Source of truth: universal-seo/packages/core/src/*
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

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeUrl(input, policy = {}) {
  const {
    siteUrl,
    preferredHost,
    trailingSlash = false,
    allowedQueryParams = null,
    stripHash = true,
  } = policy;

  const base = new URL(siteUrl);
  const trimmed = String(input || "").trim();
  const parsed = new URL(trimmed, base.origin);
  if (parsed.username || parsed.password) {
    throw new Error("Credential-bearing URLs are forbidden.");
  }

  const isRelative = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (isRelative || parsed.hostname.toLowerCase() === base.hostname.toLowerCase()) {
    parsed.protocol = base.protocol;
    parsed.hostname = (preferredHost || base.hostname).toLowerCase();
    parsed.port = base.port;
  }

  let pathname = parsed.pathname.replace(/\/{2,}/g, "/");
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  if (pathname.length > 1) {
    const hasFileExt = /\.[a-zA-Z0-9]{1,8}$/.test(pathname);
    if (trailingSlash && !hasFileExt && !pathname.endsWith("/")) pathname += "/";
    if (!trailingSlash && pathname.endsWith("/")) pathname = pathname.slice(0, -1);
  }
  parsed.pathname = pathname;

  const nextParams = new URLSearchParams();
  for (const [k, v] of Array.from(parsed.searchParams.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    if (TRACKING_PARAMS.has(k.toLowerCase())) continue;
    if (Array.isArray(allowedQueryParams) && !allowedQueryParams.includes(k)) continue;
    nextParams.append(k, v);
  }
  const s = nextParams.toString();
  parsed.search = s ? `?${s}` : "";
  if (stripHash) parsed.hash = "";
  return parsed.toString();
}

function buildRobotsTxt(config, options = {}) {
  const environment = options.environment || "production";
  const envPolicy = config.environments?.[environment];
  const isIndexableEnv = envPolicy ? envPolicy.indexable !== false : environment === "production";

  if (!isIndexableEnv) {
    return ["# Non-production environment", "User-agent: *", "Disallow: /", ""].join("\n");
  }

  const lines = ["User-agent: *"];
  for (const d of config.robots?.disallow || []) lines.push(`Disallow: ${d}`);
  for (const a of config.robots?.allow || ["/"]) lines.push(`Allow: ${a}`);
  if (config.sitemap?.enabled !== false && config.robots?.sitemapPath) {
    lines.push(
      "",
      `Sitemap: ${normalizeUrl(config.robots.sitemapPath, {
        siteUrl: config.siteUrl,
        preferredHost: config.preferredHost,
      })}`
    );
  }
  lines.push("");
  return lines.join("\n");
}

function buildSitemap(routes = [], config = {}) {
  const MAX_URLS = Math.min(config.sitemap?.maxUrlsPerFile ?? 45000, 50000);
  const policy = {
    siteUrl: config.siteUrl,
    preferredHost: config.preferredHost,
    trailingSlash: Boolean(config.trailingSlash),
  };
  const siteHost = new URL(config.siteUrl).hostname.toLowerCase();
  const seen = new Set();
  const entries = [];

  for (const r of routes) {
    if (!r || !r.path || (r.status ?? 200) !== 200 || r.isPublic === false) continue;
    if (r.seo?.robots?.index === false) continue;

    let loc;
    try {
      loc = normalizeUrl(r.seo?.canonical || r.url || r.path, policy);
    } catch {
      continue;
    }
    if (new URL(loc).hostname.toLowerCase() !== siteHost) continue;
    if (seen.has(loc)) continue;
    seen.add(loc);

    const entry = { loc };
    if (r.lastModified && !Number.isNaN(new Date(r.lastModified).getTime())) {
      entry.lastmod = new Date(r.lastModified).toISOString();
    }
    if (r.changefreq) entry.changefreq = r.changefreq;
    if (typeof r.priority === "number") entry.priority = r.priority.toFixed(1);
    if (Array.isArray(r.images)) entry.images = r.images.filter((i) => i && i.loc);
    entries.push(entry);
  }

  const renderUrlset = (chunk) => {
    const items = chunk
      .map((e) => {
        const parts = [`    <loc>${escapeXml(e.loc)}</loc>`];
        if (e.lastmod) parts.push(`    <lastmod>${escapeXml(e.lastmod)}</lastmod>`);
        if (e.changefreq) parts.push(`    <changefreq>${escapeXml(e.changefreq)}</changefreq>`);
        if (e.priority) parts.push(`    <priority>${escapeXml(e.priority)}</priority>`);
        for (const img of e.images || []) {
          parts.push("    <image:image>");
          parts.push(`      <image:loc>${escapeXml(img.loc)}</image:loc>`);
          if (img.title) parts.push(`      <image:title>${escapeXml(img.title)}</image:title>`);
          parts.push("    </image:image>");
        }
        return `  <url>\n${parts.join("\n")}\n  </url>`;
      })
      .join("\n");
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      items,
      "</urlset>",
      "",
    ].join("\n");
  };

  if (entries.length <= MAX_URLS) {
    return {
      files: [{ filename: "sitemap.xml", xml: renderUrlset(entries), urlCount: entries.length }],
      indexXml: null,
    };
  }

  const files = [];
  const indexItems = [];
  const chunks = Math.ceil(entries.length / MAX_URLS);
  for (let i = 0; i < chunks; i += 1) {
    const chunk = entries.slice(i * MAX_URLS, (i + 1) * MAX_URLS);
    const filename = `sitemap-${i + 1}.xml`;
    files.push({ filename, xml: renderUrlset(chunk), urlCount: chunk.length });
    indexItems.push(
      `  <sitemap>\n    <loc>${escapeXml(normalizeUrl(`/${filename}`, policy))}</loc>\n  </sitemap>`
    );
  }
  const indexXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    indexItems.join("\n"),
    "</sitemapindex>",
    "",
  ].join("\n");

  return { files, indexXml };
}

module.exports = {
  escapeXml,
  normalizeUrl,
  buildRobotsTxt,
  buildSitemap,
};
