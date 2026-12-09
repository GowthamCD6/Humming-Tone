/**
 * Pure audit engine converting page snapshots into deterministic, heuristic, or manual-review issues.
 */

function issue({
  ruleId,
  severity,
  checkType = "deterministic",
  url,
  message,
  recommendation,
  status = "fail",
  evidence,
}) {
  return {
    ruleId,
    severity,
    checkType,
    url,
    message,
    recommendation,
    status,
    evidence,
  };
}

export function auditPage(snapshot = {}, context = {}) {
  const issues = [];
  const url = snapshot.finalUrl || snapshot.url || "";
  const statusCode = Number(snapshot.status ?? 200);
  const isPublic = snapshot.isPublic !== false;
  const requireCanonical = context.requireCanonical !== false;

  // 1. HTTP status check
  if (isPublic && statusCode >= 400) {
    issues.push(
      issue({
        ruleId: "HTTP_STATUS_ERROR",
        severity: "critical",
        checkType: "deterministic",
        url,
        message: `Public URL returned HTTP ${statusCode}.`,
        recommendation: "Fix route/server error or remove broken references from navigation and sitemap.",
        status: "fail",
        evidence: `status=${statusCode}`,
      })
    );
  }

  // Skip HTML content checks for non-HTML or 5xx responses unless HTML parsed
  const contentType = String(snapshot.contentType || "text/html").toLowerCase();
  if (!contentType.includes("text/html") && !snapshot.htmlPresent) {
    return issues;
  }

  // 2. Robots noindex check on public page
  const robotsStr = String(snapshot.robots || snapshot.xRobotsTag || "").toLowerCase();
  const hasNoindex = /\bnoindex\b/.test(robotsStr);
  if (isPublic && hasNoindex && !snapshot.expectedNoindex) {
    issues.push(
      issue({
        ruleId: "ROBOTS_NOINDEX_PUBLIC",
        severity: "critical",
        checkType: "deterministic",
        url,
        message: "Important public page has a noindex directive.",
        recommendation: "Remove noindex for intended public pages unless suppression is deliberate.",
        status: "fail",
        evidence: `robots="${robotsStr}"`,
      })
    );
  }

  // 3. Title missing & duplicate check
  const title = String(snapshot.title || "").trim();
  if (!title) {
    issues.push(
      issue({
        ruleId: "META_TITLE_MISSING",
        severity: "high",
        checkType: "deterministic",
        url,
        message: "No meaningful <title> was found.",
        recommendation: "Provide a unique, descriptive <title> for the page.",
        status: "fail",
      })
    );
  } else if (
    !hasNoindex &&
    context.seenTitles instanceof Map &&
    context.seenTitles.has(title) &&
    context.seenTitles.get(title) !== url
  ) {
    issues.push(
      issue({
        ruleId: "META_TITLE_DUPLICATE",
        severity: "medium",
        checkType: "heuristic",
        url,
        message: `Title "${title}" is duplicated across multiple indexable pages.`,
        recommendation: "Differentiate page titles by product, category, or page intent.",
        status: "warn",
        evidence: `duplicateOf=${context.seenTitles.get(title)}`,
      })
    );
  }

  // 4. Description check
  const description = String(snapshot.description || "").trim();
  if (!description && !hasNoindex) {
    issues.push(
      issue({
        ruleId: "META_DESCRIPTION_MISSING",
        severity: "medium",
        checkType: "deterministic",
        url,
        message: "No meta description was found.",
        recommendation: "Add a concise, page-specific <meta name='description'> summary.",
        status: "warn",
      })
    );
  }

  // 5. Canonical presence & conflict checks
  const canonicals = Array.isArray(snapshot.canonicals)
    ? snapshot.canonicals.filter(Boolean)
    : snapshot.canonical
    ? [snapshot.canonical]
    : [];

  if (requireCanonical && !hasNoindex && canonicals.length === 0) {
    issues.push(
      issue({
        ruleId: "CANONICAL_MISSING",
        severity: "high",
        checkType: "deterministic",
        url,
        message: "No canonical link element found on indexable page.",
        recommendation: "Emit one self-consistent <link rel='canonical'> in document head.",
        status: "fail",
      })
    );
  } else if (canonicals.length > 1) {
    issues.push(
      issue({
        ruleId: "CANONICAL_CONFLICT",
        severity: "critical",
        checkType: "deterministic",
        url,
        message: `Multiple canonical link elements (${canonicals.length}) detected.`,
        recommendation: "Emit exactly one canonical link per HTML page.",
        status: "fail",
        evidence: canonicals.join(", "),
      })
    );
  } else if (canonicals.length === 1) {
    const can = canonicals[0];
    if (snapshot.inSitemap && can !== url) {
      issues.push(
        issue({
          ruleId: "SITEMAP_NONCANONICAL",
          severity: "high",
          checkType: "deterministic",
          url,
          message: "URL listed in sitemap declares a different canonical URL.",
          recommendation: "Ensure sitemap entries only contain final canonical URLs.",
          status: "fail",
          evidence: `url=${url}; canonical=${can}`,
        })
      );
    }
    if (snapshot.redirected && can === snapshot.initialUrl && snapshot.initialUrl !== url) {
      issues.push(
        issue({
          ruleId: "CANONICAL_CONFLICT",
          severity: "critical",
          checkType: "deterministic",
          url,
          message: "Canonical points back to pre-redirect URL.",
          recommendation: "Point canonical to the final destination URL.",
          status: "fail",
          evidence: `initial=${snapshot.initialUrl}; final=${url}; canonical=${can}`,
        })
      );
    }
  }

  // 6. Image alt text
  const images = Array.isArray(snapshot.images) ? snapshot.images : [];
  const missingAltCount = images.filter(
    (img) => img && img.alt === undefined && !img.decorative
  ).length;
  if (missingAltCount > 0) {
    issues.push(
      issue({
        ruleId: "IMAGE_ALT_MISSING",
        severity: "medium",
        checkType: "heuristic",
        url,
        message: `${missingAltCount} image(s) lack an alt attribute.`,
        recommendation: "Add meaningful alt text for informative images and alt='' for decorative images.",
        status: "warn",
        evidence: `missingAltCount=${missingAltCount}`,
      })
    );
  }

  // 7. Heading hierarchy
  const headings = Array.isArray(snapshot.headings) ? snapshot.headings : [];
  const h1Count = headings.filter((h) => Number(h.level) === 1).length;
  if (!hasNoindex && headings.length > 0 && h1Count !== 1) {
    issues.push(
      issue({
        ruleId: "HEADING_HIERARCHY",
        severity: "low",
        checkType: "heuristic",
        url,
        message: h1Count === 0 ? "Page has no <h1> heading." : `Page has ${h1Count} <h1> headings.`,
        recommendation: "Use one primary <h1> describing page content followed by ordered subheadings.",
        status: "warn",
        evidence: `h1Count=${h1Count}`,
      })
    );
  }

  // 8. JSON-LD validation
  const jsonLdBlocks = Array.isArray(snapshot.jsonLdRaw) ? snapshot.jsonLdRaw : [];
  for (let i = 0; i < jsonLdBlocks.length; i += 1) {
    const raw = jsonLdBlocks[i];
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object" || (!item["@type"] && !item["@graph"])) {
          issues.push(
            issue({
              ruleId: "JSONLD_INVALID",
              severity: "high",
              checkType: "deterministic",
              url,
              message: `JSON-LD block #${i + 1} lacks @type or @graph.`,
              recommendation: "Ensure every JSON-LD object has valid @context and @type.",
              status: "fail",
            })
          );
        }
      }
    } catch (err) {
      issues.push(
        issue({
          ruleId: "JSONLD_INVALID",
          severity: "high",
          checkType: "deterministic",
          url,
          message: `JSON-LD block #${i + 1} failed JSON parsing.`,
          recommendation: "Fix JSON syntax or use schema builder helpers with safe serialization.",
          status: "fail",
          evidence: err.message,
        })
      );
    }
  }

  // 9. Broken internal links & JS rendering delta
  if (Array.isArray(snapshot.brokenInternalLinks) && snapshot.brokenInternalLinks.length > 0) {
    issues.push(
      issue({
        ruleId: "BROKEN_INTERNAL_LINK",
        severity: "high",
        checkType: "deterministic",
        url,
        message: `${snapshot.brokenInternalLinks.length} broken internal link(s) detected.`,
        recommendation: "Fix or remove internal hrefs pointing to 4xx/5xx destinations.",
        status: "fail",
        evidence: snapshot.brokenInternalLinks.slice(0, 5).join(", "),
      })
    );
  }

  if (snapshot.jsContentMissing) {
    issues.push(
      issue({
        ruleId: "JS_CONTENT_MISSING",
        severity: "high",
        checkType: "manual-review-required",
        url,
        message: "Critical content or links appear only after client-side JavaScript hydration.",
        recommendation: "Prefer SSR or build-time prerendering for key landing/product routes intended to rank.",
        status: "warn",
        evidence: snapshot.jsContentEvidence || "rawHtmlTextLength < renderedTextLength threshold",
      })
    );
  }

  return issues;
}

export function summarizeAudit(reports = []) {
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  const byStatus = { fail: 0, warn: 0, pass: 0 };
  const byRule = {};
  let affectedUrls = 0;

  for (const report of reports) {
    const issues = report.issues || [];
    if (issues.some((i) => i.status === "fail" || i.status === "warn")) {
      affectedUrls += 1;
    }
    for (const item of issues) {
      bySeverity[item.severity] = (bySeverity[item.severity] || 0) + 1;
      byStatus[item.status] = (byStatus[item.status] || 0) + 1;
      byRule[item.ruleId] = (byRule[item.ruleId] || 0) + 1;
    }
  }

  return {
    totalUrlsChecked: reports.length,
    affectedUrls,
    bySeverity,
    byStatus,
    byRule,
  };
}
