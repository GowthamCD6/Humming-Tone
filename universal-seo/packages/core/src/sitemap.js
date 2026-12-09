import { normalizeUrl } from "./urls.js";

const MAX_PROTOCOL_URLS = 50000;

export function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function isValidIsoTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

export function buildSitemap(routes = [], config = {}) {
  const warnings = [];
  const excluded = [];
  const policy = {
    siteUrl: config.siteUrl,
    preferredHost: config.preferredHost,
    trailingSlash: Boolean(config.trailingSlash),
    allowedQueryParams: config.canonicalQueryAllowlist || [],
  };

  const siteHost = new URL(config.siteUrl).hostname.toLowerCase();
  const maxPerFile = Math.min(config.sitemap?.maxUrlsPerFile ?? 45000, MAX_PROTOCOL_URLS);
  const includeLastModified = config.sitemap?.includeLastModified !== false;

  const seenUrls = new Set();
  const entries = [];

  for (const route of routes) {
    if (!route || !route.path) continue;
    const status = route.status ?? 200;
    if (status !== 200) {
      excluded.push({ path: route.path, reason: `HTTP status ${status}` });
      continue;
    }
    if (route.isPublic === false) {
      excluded.push({ path: route.path, reason: "non-public route" });
      continue;
    }
    if (route.seo?.robots?.index === false) {
      excluded.push({ path: route.path, reason: "noindex directive" });
      continue;
    }

    let loc;
    try {
      loc = normalizeUrl(route.seo?.canonical || route.url || route.path, policy);
    } catch (err) {
      warnings.push(`Skipped malformed route ${route.path}: ${err.message}`);
      excluded.push({ path: route.path, reason: "malformed URL" });
      continue;
    }

    const locParsed = new URL(loc);
    if (locParsed.hostname.toLowerCase() !== siteHost) {
      excluded.push({ path: route.path, reason: `off-origin canonical (${locParsed.hostname})` });
      continue;
    }

    // Ensure non-canonical routes pointing elsewhere do not produce duplicate/redirected sitemap entries
    if (route.path) {
      const normalizedOwnPath = normalizeUrl(route.path, policy);
      if (normalizedOwnPath !== loc && route.seo?.canonical) {
        excluded.push({ path: route.path, reason: `non-canonical variant -> ${loc}` });
        continue;
      }
    }

    if (seenUrls.has(loc)) {
      excluded.push({ path: route.path, reason: "duplicate canonical URL" });
      continue;
    }
    seenUrls.add(loc);

    const entry = { loc };
    if (includeLastModified && isValidIsoTimestamp(route.lastModified)) {
      entry.lastmod = new Date(route.lastModified).toISOString();
    }
    if (route.changefreq) entry.changefreq = route.changefreq;
    if (typeof route.priority === "number" && route.priority >= 0 && route.priority <= 1) {
      entry.priority = route.priority.toFixed(1);
    }

    entries.push(entry);
  }

  const files = [];
  if (entries.length <= maxPerFile) {
    const xml = renderUrlsetXml(entries);
    files.push({ filename: "sitemap.xml", xml, urlCount: entries.length });
    return { files, indexXml: null, warnings, excluded };
  }

  const totalChunks = Math.ceil(entries.length / maxPerFile);
  const indexEntries = [];
  for (let i = 0; i < totalChunks; i += 1) {
    const chunk = entries.slice(i * maxPerFile, (i + 1) * maxPerFile);
    const filename = `sitemap-${i + 1}.xml`;
    files.push({ filename, xml: renderUrlsetXml(chunk), urlCount: chunk.length });
    indexEntries.push({
      loc: normalizeUrl(`/${filename}`, { siteUrl: config.siteUrl, trailingSlash: false }),
    });
  }

  const indexXml = renderSitemapIndexXml(indexEntries);
  return { files, indexXml, warnings, excluded };
}

function renderUrlsetXml(entries) {
  const items = entries
    .map((entry) => {
      const parts = [`    <loc>${escapeXml(entry.loc)}</loc>`];
      if (entry.lastmod) parts.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
      if (entry.changefreq) parts.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
      if (entry.priority) parts.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
      return `  <url>\n${parts.join("\n")}\n  </url>`;
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    items,
    "</urlset>",
    "",
  ]
    .filter((line) => line !== "")
    .join("\n") + "\n";
}

function renderSitemapIndexXml(entries) {
  const items = entries
    .map((entry) => `  <sitemap>\n    <loc>${escapeXml(entry.loc)}</loc>\n  </sitemap>`)
    .join("\n");
  return (
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      items,
      "</sitemapindex>",
    ].join("\n") + "\n"
  );
}
