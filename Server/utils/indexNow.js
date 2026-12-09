/**
 * IndexNow client for notifying Bing & participating search engines
 * when products or key catalog pages are added, updated, or deactivated.
 * Keeps keys out of client bundles and retries with exponential backoff.
 */

const DEDUPE_TTL_MS = 60 * 1000;
const recentSubmissions = new Map();

function getSiteOrigin() {
  const raw = process.env.SITE_URL || process.env.CLIENT_URL || "https://www.hummingtone.com";
  return raw.replace(/\/+$/, "");
}

async function submitUrlsToIndexNow(urls = []) {
  const key = (process.env.INDEXNOW_KEY || "").trim();
  if (!key) {
    return { skipped: true, reason: "INDEXNOW_KEY not configured" };
  }

  const siteOrigin = getSiteOrigin();
  const host = new URL(siteOrigin).hostname.toLowerCase();
  const endpoint = (process.env.INDEXNOW_ENDPOINT || "https://api.indexnow.org/indexnow").trim();
  const keyLocation = (process.env.INDEXNOW_KEY_LOCATION || `${siteOrigin}/${key}.txt`).trim();

  const now = Date.now();
  const validSameHostUrls = [];
  for (const rawUrl of urls) {
    try {
      const parsed = new URL(rawUrl, siteOrigin);
      if (parsed.hostname.toLowerCase() !== host) continue;
      const canonical = parsed.toString();
      const prevTime = recentSubmissions.get(canonical);
      if (prevTime && now - prevTime < DEDUPE_TTL_MS) continue;
      recentSubmissions.set(canonical, now);
      validSameHostUrls.push(canonical);
    } catch {
      // Ignore malformed URLs
    }
  }

  // Prune old dedupe entries
  if (recentSubmissions.size > 5000) {
    for (const [k, ts] of recentSubmissions.entries()) {
      if (now - ts >= DEDUPE_TTL_MS) recentSubmissions.delete(k);
    }
  }

  if (validSameHostUrls.length === 0) {
    return { skipped: true, reason: "No unsubmitted same-host URLs" };
  }

  const payload = {
    host,
    key,
    keyLocation,
    urlList: validSameHostUrls.slice(0, 10000),
  };

  const maxRetries = 3;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok || res.status === 202) {
        console.log(`[IndexNow] Submitted ${payload.urlList.length} URL(s) (HTTP ${res.status}).`);
        return { ok: true, status: res.status, count: payload.urlList.length };
      }
      console.warn(`[IndexNow] Attempt ${attempt + 1} returned HTTP ${res.status}`);
    } catch (err) {
      console.warn(`[IndexNow] Attempt ${attempt + 1} failed:`, err.message);
    }

    if (attempt < maxRetries) {
      const delayMs = 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return { ok: false, error: "Exhausted retries submitting to IndexNow" };
}

function notifyProductChanged(productId) {
  if (!productId || !process.env.INDEXNOW_KEY) return;
  const siteOrigin = getSiteOrigin();
  const urls = [
    `${siteOrigin}/usertab/details/${productId}`,
    `${siteOrigin}/usertab/all-products`,
    `${siteOrigin}/usertab/home`,
  ];
  // Fire-and-forget asynchronous notification
  submitUrlsToIndexNow(urls).catch((err) => {
    console.warn("[IndexNow] Background dispatch error:", err.message);
  });
}

module.exports = {
  submitUrlsToIndexNow,
  notifyProductChanged,
};
