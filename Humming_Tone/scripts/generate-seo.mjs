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

const HOME_IMAGES = [
  {
    loc: "https://res.cloudinary.com/agoiw3rz/image/upload/f_auto,q_auto,w_1800/v1788019113/hummingtone/site-assets/home1_1788019104412.png",
    title: "Humming Tone Contemporary Apparel Collection",
  },
  {
    loc: "https://res.cloudinary.com/agoiw3rz/image/upload/f_auto,q_auto,w_1200/v1788019101/hummingtone/site-assets/craftsmanship_1788019099963.jpg",
    title: "Humming Tone Bespoke Atelier Craftsmanship",
  },
  {
    loc: "https://res.cloudinary.com/agoiw3rz/image/upload/f_auto,q_auto,w_400/v1788019114/hummingtone/site-assets/logo_1788019115174.png",
    title: "Humming Tone Official Logo",
  },
];

const ABOUT_IMAGES = [
  {
    loc: "https://res.cloudinary.com/agoiw3rz/image/upload/f_auto,q_auto,w_1600/v1788019093/hummingtone/site-assets/about_hero_1788019093351.jpg",
    title: "Humming Tone Atelier Studio",
  },
  {
    loc: "https://res.cloudinary.com/agoiw3rz/image/upload/f_auto,q_auto,w_1200/v1788019091/hummingtone/site-assets/about_detail_1788019091290.jpg",
    title: "Precision Tailoring Detail at Humming Tone",
  },
];

const BASE_STATIC_ROUTES = [
  { path: "/usertab/home", changefreq: "daily", priority: "1.0", images: HOME_IMAGES },
  { path: "/usertab/all-products", changefreq: "daily", priority: "0.9" },
  { path: "/usertab/featured-products", changefreq: "daily", priority: "0.9" },
  { path: "/usertab/customize", changefreq: "weekly", priority: "0.8" },
  { path: "/usertab/about-us", changefreq: "monthly", priority: "0.6", images: ABOUT_IMAGES },
  { path: "/usertab/contact_us", changefreq: "monthly", priority: "0.6" },
  { path: "/usertab/shipping_info", changefreq: "monthly", priority: "0.5" },
  { path: "/usertab/return_&_exchange", changefreq: "monthly", priority: "0.5" },
  { path: "/usertab/privacy_policy", changefreq: "yearly", priority: "0.3" },
  { path: "/usertab/terms_of_service", changefreq: "yearly", priority: "0.3" },
];

const GENDER_PATHS = {
  men: "/usertab/men",
  women: "/usertab/women",
  children: "/usertab/children",
  baby: "/usertab/baby",
  sports: "/usertab/sports",
};

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function resolveProductImage(imagePath) {
  if (!imagePath || typeof imagePath !== "string") return null;
  if (/^https?:\/\//i.test(imagePath)) {
    if (imagePath.includes("cloudinary.com") && !imagePath.includes("/f_auto")) {
      return imagePath.replace("/upload/", "/upload/f_auto,q_auto/");
    }
    return imagePath;
  }
  const clean = imagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `${API_URL}/${clean.startsWith("uploads/") ? clean : `uploads/${clean}`}`;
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

async function fetchJson(endpoint) {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function main() {
  await fs.mkdir(publicDir, { recursive: true });
  await fs.writeFile(path.join(publicDir, "robots.txt"), buildRobots(), "utf8");

  const [productsData, siteContent] = await Promise.all([
    fetchJson("/user/fetch_products"),
    fetchJson("/api/site-content"),
  ]);

  const products = Array.isArray(productsData) ? productsData : [];
  const genderStatus = siteContent?.genderStatus || {};

  const seen = new Set();
  const entries = [];

  for (const r of BASE_STATIC_ROUTES) {
    const loc = `${SITE_URL}${r.path}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    entries.push({ ...r, loc });
  }

  for (const [genderKey, genderPath] of Object.entries(GENDER_PATHS)) {
    const matchedEntry = Object.entries(genderStatus).find(
      ([k]) => k.toLowerCase() === genderKey
    );
    const isActive = matchedEntry ? matchedEntry[1] === true : Object.keys(genderStatus).length === 0;
    if (!isActive) continue;
    const loc = `${SITE_URL}${genderPath}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    entries.push({ loc, changefreq: "weekly", priority: "0.8" });
  }

  for (const p of products) {
    if (!p || !p.id) continue;
    const loc = `${SITE_URL}/usertab/details/${p.id}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    const updated = p.updated_at || p.created_at;
    const validDate =
      updated && !Number.isNaN(new Date(updated).getTime())
        ? new Date(updated).toISOString()
        : null;
    const imgUrl = resolveProductImage(p.image_path);
    entries.push({
      loc,
      lastmod: validDate,
      changefreq: "weekly",
      priority: "0.7",
      images: imgUrl ? [{ loc: imgUrl, title: p.name || "Humming Tone Apparel" }] : [],
    });
  }

  const xmlItems = entries
    .map((e) => {
      const lines = [`    <loc>${escapeXml(e.loc)}</loc>`];
      if (e.lastmod) lines.push(`    <lastmod>${escapeXml(e.lastmod)}</lastmod>`);
      if (e.changefreq) lines.push(`    <changefreq>${escapeXml(e.changefreq)}</changefreq>`);
      if (e.priority) lines.push(`    <priority>${escapeXml(e.priority)}</priority>`);
      for (const img of e.images || []) {
        if (!img?.loc) continue;
        lines.push("    <image:image>");
        lines.push(`      <image:loc>${escapeXml(img.loc)}</image:loc>`);
        if (img.title) lines.push(`      <image:title>${escapeXml(img.title)}</image:title>`);
        lines.push("    </image:image>");
      }
      return `  <url>\n${lines.join("\n")}\n  </url>`;
    })
    .join("\n");

  const sitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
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
