import {
  buildRobotsTxt,
  buildSitemap,
  escapeXml,
  serializeJsonLd,
} from "../../../core/src/index.js";

/**
 * Render resolved SEO metadata to an HTML <head> string for Node.js SSR templates.
 */
export function renderHeadTagsHtml(resolvedSeo = {}) {
  const tags = [];
  if (resolvedSeo.title) {
    tags.push(`<title>${escapeXml(resolvedSeo.title)}</title>`);
  }
  if (resolvedSeo.description) {
    tags.push(`<meta name="description" content="${escapeXml(resolvedSeo.description)}">`);
  }
  if (resolvedSeo.robotsContent) {
    tags.push(`<meta name="robots" content="${escapeXml(resolvedSeo.robotsContent)}">`);
  }
  if (resolvedSeo.canonical) {
    tags.push(`<link rel="canonical" href="${escapeXml(resolvedSeo.canonical)}">`);
  }
  if (resolvedSeo.ogType) {
    tags.push(`<meta property="og:type" content="${escapeXml(resolvedSeo.ogType)}">`);
  }
  if (resolvedSeo.ogTitle) {
    tags.push(`<meta property="og:title" content="${escapeXml(resolvedSeo.ogTitle)}">`);
  }
  if (resolvedSeo.ogDescription) {
    tags.push(`<meta property="og:description" content="${escapeXml(resolvedSeo.ogDescription)}">`);
  }
  if (resolvedSeo.ogUrl) {
    tags.push(`<meta property="og:url" content="${escapeXml(resolvedSeo.ogUrl)}">`);
  }
  if (resolvedSeo.ogImage) {
    tags.push(`<meta property="og:image" content="${escapeXml(resolvedSeo.ogImage)}">`);
  }
  if (resolvedSeo.twitterCard) {
    tags.push(`<meta name="twitter:card" content="${escapeXml(resolvedSeo.twitterCard)}">`);
  }
  if (resolvedSeo.twitterTitle) {
    tags.push(`<meta name="twitter:title" content="${escapeXml(resolvedSeo.twitterTitle)}">`);
  }
  if (resolvedSeo.twitterDescription) {
    tags.push(`<meta name="twitter:description" content="${escapeXml(resolvedSeo.twitterDescription)}">`);
  }
  if (resolvedSeo.twitterImage) {
    tags.push(`<meta name="twitter:image" content="${escapeXml(resolvedSeo.twitterImage)}">`);
  }
  for (const alt of resolvedSeo.alternates || []) {
    if (alt.hreflang && alt.href) {
      tags.push(
        `<link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}">`
      );
    }
  }
  for (const schema of resolvedSeo.jsonLd || []) {
    tags.push(`<script type="application/ld+json">${serializeJsonLd(schema)}</script>`);
  }
  return tags.join("\n");
}

export function noIndexMiddleware(directive = "noindex, nofollow") {
  return (_req, res, next) => {
    res.setHeader("X-Robots-Tag", directive);
    next();
  };
}

export function createRobotsHandler(config, options = {}) {
  return (_req, res) => {
    const env = typeof options.getEnvironment === "function"
      ? options.getEnvironment()
      : options.environment || "production";
    const body = buildRobotsTxt(config, { environment: env });
    res.status(200);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(body);
  };
}

export function createSitemapHandler({ config, getRoutes }) {
  return async (req, res, next) => {
    try {
      const routes = typeof getRoutes === "function" ? await getRoutes(req) : [];
      const result = buildSitemap(routes, config);
      const path = String(req.path || "/sitemap.xml");

      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=1800");

      if (path === "/sitemap-index.xml" && result.indexXml) {
        return res.status(200).send(result.indexXml);
      }

      const match = path.match(/\/(sitemap(?:-\d+)?\.xml)$/);
      const requestedFile = match ? match[1] : "sitemap.xml";
      const fileObj = result.files.find((f) => f.filename === requestedFile) || result.files[0];

      if (!fileObj) {
        return res.status(404).send("Sitemap not available");
      }
      return res.status(200).send(fileObj.xml);
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * IndexNow client with deduplication and exponential backoff retry.
 */
export function createIndexNowClient({
  host,
  key,
  keyLocation,
  endpoint = "https://api.indexnow.org/indexnow",
  fetchImpl = globalThis.fetch,
  maxRetries = 3,
} = {}) {
  const recentUrls = new Map();
  const DEDUPE_TTL_MS = 60 * 1000;

  async function submitUrls(urls = []) {
    if (!key || !host || !Array.isArray(urls) || urls.length === 0) {
      return { skipped: true, reason: "Missing key, host, or URLs" };
    }
    const now = Date.now();
    const cleanHost = String(host).replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
    const uniqueSameHost = [];

    for (const raw of urls) {
      try {
        const u = new URL(raw);
        if (u.hostname.toLowerCase() !== cleanHost) continue;
        const lastSent = recentUrls.get(u.toString());
        if (lastSent && now - lastSent < DEDUPE_TTL_MS) continue;
        recentUrls.set(u.toString(), now);
        uniqueSameHost.push(u.toString());
      } catch {
        // ignore invalid URL
      }
    }

    if (uniqueSameHost.length === 0) {
      return { skipped: true, reason: "No new valid same-host URLs to submit" };
    }

    const payload = {
      host: cleanHost,
      key,
      keyLocation: keyLocation || `https://${cleanHost}/${key}.txt`,
      urlList: uniqueSameHost.slice(0, 10000),
    };

    let attempt = 0;
    let lastError = null;
    while (attempt <= maxRetries) {
      try {
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify(payload),
        });
        if (res.ok || res.status === 202) {
          return { ok: true, status: res.status, submitted: payload.urlList.length };
        }
        lastError = new Error(`IndexNow HTTP ${res.status}`);
      } catch (err) {
        lastError = err;
      }
      attempt += 1;
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt - 1)));
      }
    }

    return { ok: false, error: lastError?.message || "IndexNow failed" };
  }

  return { submitUrls };
}
