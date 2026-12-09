#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const publicDir = path.join(projectRoot, "public");

const SITE_URL = (process.env.VITE_SITE_URL || "https://www.hummingtone.com").replace(/\/+$/, "");
const API_URL = (process.env.VITE_API_URL || "https://api.hummingtone.com").replace(/\/+$/, "");
const ENV_NAME =
  process.env.VERCEL_ENV === "preview"
    ? "preview"
    : process.env.SEO_ENV || "production";

const PUBLIC_STATIC_ROUTES = [
  { path: "/usertab/home", changefreq: "daily", priority: "1.0" },
  { path: "/usertab/all-products", changefreq: "daily", priority: "0.9" },
  { path: "/usertab/featured-products", changefreq: "daily", priority: "0.9" },
  { path: "/usertab/men", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/women", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/children", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/baby", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/sports", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/customize", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/about-us", changefreq: "monthly", priority: "0.6" },
  { path: "/usertab/contact_us", changefreq: "monthly", priority: "0.6" },
  { path: "/usertab/shipping_info", changefreq: "monthly", priority: "0.5" },
  { path: "/usertab/return_&_exchange", changefreq: "monthly", priority: "0.5" },
  { path: "/usertab/privacy_policy", changefreq: "yearly", priority: "0.3" },
  { path: "/usertab/terms_of_service", changefreq: "yearly", priority: "0.3" },
];

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildRobots() {
  if (ENV_NAME !== "production") {
    return ["User-agent: *", "Disallow: /", ""].join("\n");
  }
  return [
    "User-agent: *",
    "Disallow: /admin/",
    "Disallow: /login",
    "Disallow: /dashboard",
    "Allow: /",
    "",
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    "",
  ].join("\n");
}

async function fetchActiveProducts() {
  try {
    const res = await fetch(`${API_URL}/user/fetch_products`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function main() {
  await fs.mkdir(publicDir, { recursive: true });
  await fs.writeFile(path.join(publicDir, "robots.txt"), buildRobots(), "utf8");

  const products = await fetchActiveProducts();
  const seen = new Set();
  const entries = [];

  for (const r of PUBLIC_STATIC_ROUTES) {
    const loc = `${SITE_URL}${r.path}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    entries.push({ loc, changefreq: r.changefreq, priority: r.priority });
  }

  for (const p of products) {
    if (!p || !p.id) continue;
    const loc = `${SITE_URL}/usertab/details/${p.id}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    const updated = p.updated_at || p.created_at;
    const validDate = updated && !Number.isNaN(new Date(updated).getTime())
      ? new Date(updated).toISOString()
      : null;
    entries.push({
      loc,
      lastmod: validDate,
      changefreq: "weekly",
      priority: "0.7",
    });
  }

  const xmlItems = entries
    .map((e) => {
      const lines = [`    <loc>${escapeXml(e.loc)}</loc>`];
      if (e.lastmod) lines.push(`    <lastmod>${escapeXml(e.lastmod)}</lastmod>`);
      if (e.changefreq) lines.push(`    <changefreq>${escapeXml(e.changefreq)}</changefreq>`);
      if (e.priority) lines.push(`    <priority>${escapeXml(e.priority)}</priority>`);
      return `  <url>\n${lines.join("\n")}\n  </url>`;
    })
    .join("\n");

  const sitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    xmlItems,
    "</urlset>",
    "",
  ].join("\n");

  await fs.writeFile(path.join(publicDir, "sitemap.xml"), sitemapXml, "utf8");
  console.log(
    `[generate-seo] Wrote robots.txt and sitemap.xml (${entries.length} URLs, env=${ENV_NAME}).`
  );
}

main().catch((err) => {
  console.error("[generate-seo] Failed:", err);
  process.exit(1);
});
