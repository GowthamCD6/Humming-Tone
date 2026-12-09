import { auditPage, summarizeAudit, escapeXml } from "../../core/src/index.js";

function parseHtmlSnapshot(html, url) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "";

  const metaRegex = /<meta\b([^>]*)>/gi;
  let description = "";
  let robots = "";
  let m;
  while ((m = metaRegex.exec(html)) !== null) {
    const attrs = m[1];
    const nameMatch = attrs.match(/\bname\s*=\s*["']([^"']+)["']/i);
    const contentMatch = attrs.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (nameMatch && contentMatch) {
      const n = nameMatch[1].toLowerCase();
      if (n === "description" && !description) description = contentMatch[1];
      if (n === "robots") robots = robots ? `${robots},${contentMatch[1]}` : contentMatch[1];
    }
  }

  const canonicals = [];
  const linkRegex = /<link\b([^>]*)>/gi;
  while ((m = linkRegex.exec(html)) !== null) {
    const attrs = m[1];
    if (/\brel\s*=\s*["']canonical["']/i.test(attrs)) {
      const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i);
      if (hrefMatch) canonicals.push(hrefMatch[1]);
    }
  }

  const headings = [];
  const hRegex = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  while ((m = hRegex.exec(html)) !== null) {
    headings.push({
      level: Number(m[1]),
      text: m[2].replace(/<[^>]+>/g, "").trim(),
    });
  }

  const images = [];
  const imgRegex = /<img\b([^>]*)>/gi;
  while ((m = imgRegex.exec(html)) !== null) {
    const attrs = m[1];
    const altMatch = attrs.match(/\balt\s*=\s*["']([^"']*)["']/i);
    const ariaHidden = /\baria-hidden\s*=\s*["']true["']/i.test(attrs);
    images.push({
      alt: altMatch ? altMatch[1] : undefined,
      decorative: ariaHidden || (altMatch && altMatch[1] === ""),
    });
  }

  const jsonLdRaw = [];
  const ldRegex = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((m = ldRegex.exec(html)) !== null) {
    jsonLdRaw.push(m[1].trim());
  }

  const anchors = [];
  const aRegex = /<a\b([^>]*)>/gi;
  while ((m = aRegex.exec(html)) !== null) {
    const hrefMatch = m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (hrefMatch) anchors.push(hrefMatch[1]);
  }

  const bodyText = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    url,
    title,
    description,
    robots,
    canonicals,
    headings,
    images,
    jsonLdRaw,
    anchors,
    bodyTextLength: bodyText.length,
    htmlPresent: true,
  };
}

function parseRobotsDisallow(robotsTxt) {
  const disallowed = [];
  let activeForAll = false;
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    const [k, ...rest] = line.split(":");
    const key = k.trim().toLowerCase();
    const val = rest.join(":").trim();
    if (key === "user-agent") {
      activeForAll = val === "*";
    } else if (key === "disallow" && activeForAll && val) {
      disallowed.push(val);
    }
  }
  return disallowed;
}

export async function crawlAndAudit({
  origin,
  startPaths = ["/"],
  maxPages = 50,
  maxDepth = 3,
  timeoutMs = 10000,
  userAgent = "UniversalSEOAuditBot/1.0 (+safe-crawler)",
  respectRobots = true,
  sitemapPath = "/sitemap.xml",
  fetchImpl = globalThis.fetch,
} = {}) {
  const base = new URL(origin);
  const visited = new Set();
  const queue = startPaths.map((p) => ({
    url: new URL(p, base.origin).toString(),
    depth: 0,
  }));

  let disallowedPrefixes = [];
  const siteWideIssues = [];
  const sitemapUrls = new Set();

  if (respectRobots) {
    try {
      const rRes = await fetchImpl(new URL("/robots.txt", base.origin).toString(), {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (rRes.ok) {
        disallowedPrefixes = parseRobotsDisallow(await rRes.text());
      }
    } catch (err) {
      siteWideIssues.push({
        ruleId: "ROBOTS_FETCH_ERROR",
        severity: "medium",
        checkType: "deterministic",
        url: new URL("/robots.txt", base.origin).toString(),
        message: "Failed to fetch /robots.txt.",
        recommendation: "Serve valid text/plain /robots.txt at origin root.",
        status: "warn",
        evidence: err.message,
      });
    }
  }

  if (sitemapPath) {
    const sUrl = new URL(sitemapPath, base.origin).toString();
    try {
      const sRes = await fetchImpl(sUrl, {
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const xml = await sRes.text();
      if (!sRes.ok || !xml.includes("<urlset")) {
        siteWideIssues.push({
          ruleId: "SITEMAP_NON_200",
          severity: "high",
          checkType: "deterministic",
          url: sUrl,
          message: `Sitemap returned status ${sRes.status} or invalid XML.`,
          recommendation: "Serve valid XML urlset with HTTP 200.",
          status: "fail",
          evidence: `status=${sRes.status}`,
        });
      } else {
        const locRegex = /<loc>([\s\S]*?)<\/loc>/gi;
        let m;
        while ((m = locRegex.exec(xml)) !== null) {
          sitemapUrls.add(m[1].trim());
          if (!visited.has(m[1].trim()) && queue.length < maxPages) {
            queue.push({ url: m[1].trim(), depth: 1 });
          }
        }
      }
    } catch (err) {
      siteWideIssues.push({
        ruleId: "SITEMAP_NON_200",
        severity: "high",
        checkType: "deterministic",
        url: sUrl,
        message: "Unable to fetch configured sitemap URL.",
        recommendation: "Ensure sitemap.xml is reachable over HTTP(S).",
        status: "fail",
        evidence: err.message,
      });
    }
  }

  const seenTitles = new Map();
  const reports = [];
  const statusMap = new Map();

  while (queue.length > 0 && visited.size < maxPages) {
    const { url, depth } = queue.shift();
    if (visited.has(url)) continue;

    const u = new URL(url);
    if (u.origin !== base.origin) continue;
    if (
      respectRobots &&
      disallowedPrefixes.some((prefix) => u.pathname.startsWith(prefix))
    ) {
      continue;
    }
    visited.add(url);

    try {
      const res = await fetchImpl(url, {
        headers: { "User-Agent": userAgent },
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      statusMap.set(url, res.status);
      const contentType = res.headers.get("content-type") || "";
      const xRobotsTag = res.headers.get("x-robots-tag") || "";
      const html = contentType.includes("text/html") ? await res.text() : "";
      const parsed = html
        ? parseHtmlSnapshot(html, res.url || url)
        : { url: res.url || url, htmlPresent: false, anchors: [] };

      const snapshot = {
        ...parsed,
        initialUrl: url,
        finalUrl: res.url || url,
        redirected: Boolean(res.redirected),
        status: res.status,
        contentType,
        xRobotsTag,
        inSitemap: sitemapUrls.has(url),
        jsContentMissing: parsed.htmlPresent && parsed.bodyTextLength < 40,
      };

      const issues = auditPage(snapshot, { seenTitles });
      if (parsed.title && !seenTitles.has(parsed.title)) {
        seenTitles.set(parsed.title, snapshot.finalUrl);
      }

      reports.push({
        url: snapshot.finalUrl,
        checkedAt: new Date().toISOString(),
        status: res.status,
        issues,
      });

      if (depth < maxDepth) {
        for (const href of parsed.anchors || []) {
          if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
            continue;
          }
          try {
            const nextUrl = new URL(href, snapshot.finalUrl);
            nextUrl.hash = "";
            if (nextUrl.origin === base.origin && !visited.has(nextUrl.toString())) {
              queue.push({ url: nextUrl.toString(), depth: depth + 1 });
            }
          } catch {
            // skip invalid href
          }
        }
      }
    } catch (err) {
      reports.push({
        url,
        checkedAt: new Date().toISOString(),
        status: 0,
        issues: [
          {
            ruleId: "HTTP_STATUS_ERROR",
            severity: "critical",
            checkType: "deterministic",
            url,
            message: `Request failed while crawling ${url}.`,
            recommendation: "Verify target server availability and route handling.",
            status: "fail",
            evidence: err.message,
          },
        ],
      });
    }
  }

  return {
    origin: base.origin,
    checkedAt: new Date().toISOString(),
    summary: summarizeAudit([...reports, { url: base.origin, issues: siteWideIssues }]),
    siteWideIssues,
    reports,
  };
}

export function formatAuditReport(auditResult, format = "json") {
  if (format === "md" || format === "markdown") {
    const lines = [
      `# Technical SEO Audit Report — ${auditResult.origin}`,
      `Checked at: ${auditResult.checkedAt}`,
      `- URLs checked: ${auditResult.summary.totalUrlsChecked}`,
      `- Affected URLs: ${auditResult.summary.affectedUrls}`,
      "",
    ];
    for (const report of auditResult.reports) {
      if (report.issues.length === 0) continue;
      lines.push(`## ${report.url} (HTTP ${report.status})`);
      for (const issue of report.issues) {
        lines.push(
          `- **[${issue.severity.toUpperCase()} | ${issue.ruleId} | ${issue.checkType}]** ${issue.message} — _${issue.recommendation}_`
        );
      }
      lines.push("");
    }
    return lines.join("\n");
  }

  if (format === "html") {
    const rows = auditResult.reports
      .flatMap((r) => r.issues.map((i) => ({ ...i, pageUrl: r.url })))
      .map(
        (i) =>
          `<tr><td>${escapeXml(i.ruleId)}</td><td>${escapeXml(i.severity)}</td><td>${escapeXml(
            i.checkType
          )}</td><td>${escapeXml(i.pageUrl)}</td><td>${escapeXml(i.message)}</td></tr>`
      )
      .join("\n");
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SEO Audit Report</title></head><body><h1>SEO Audit: ${escapeXml(
      auditResult.origin
    )}</h1><table border="1" cellpadding="6"><thead><tr><th>Rule</th><th>Severity</th><th>Check Type</th><th>URL</th><th>Message</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  }

  return JSON.stringify(auditResult, null, 2);
}
