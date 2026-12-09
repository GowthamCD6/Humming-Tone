const express = require("express");
const db = require("../../config/db");
const { buildRobotsTxt, buildSitemap } = require("../../seo/core.cjs");

const router = express.Router();

const SITE_URL = (process.env.SITE_URL || process.env.CLIENT_URL || "https://www.hummingtone.com").replace(
  /\/+$/,
  ""
);

function getSeoConfig() {
  return {
    siteUrl: SITE_URL,
    preferredHost: new URL(SITE_URL).hostname,
    trailingSlash: false,
    sitemap: {
      enabled: true,
      path: "/sitemap.xml",
      includeLastModified: true,
      maxUrlsPerFile: 45000,
    },
    robots: {
      allow: ["/"],
      disallow: [
        "/admin/",
        "/login",
        "/dashboard",
      ],
      sitemapPath: "/sitemap.xml",
    },
    environments: {
      production: { indexable: true },
      preview: { indexable: false },
      staging: { indexable: false },
    },
  };
}

const STATIC_PUBLIC_ROUTES = [
  {
    path: "/usertab/home",
    changefreq: "daily",
    priority: 1.0,
    images: [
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
    ],
  },
  { path: "/usertab/all-products", changefreq: "daily", priority: 0.9 },
  { path: "/usertab/featured-products", changefreq: "daily", priority: 0.9 },
  { path: "/usertab/customize", changefreq: "weekly", priority: 0.8 },
  { path: "/usertab/about-us", changefreq: "monthly", priority: 0.6 },
  { path: "/usertab/contact_us", changefreq: "monthly", priority: 0.6 },
  { path: "/usertab/shipping_info", changefreq: "monthly", priority: 0.5 },
  { path: "/usertab/return_&_exchange", changefreq: "monthly", priority: 0.5 },
  { path: "/usertab/privacy_policy", changefreq: "yearly", priority: 0.3 },
  { path: "/usertab/terms_of_service", changefreq: "yearly", priority: 0.3 },
];

const GENDER_ROUTE_MAP = {
  men: "/usertab/men",
  women: "/usertab/women",
  children: "/usertab/children",
  baby: "/usertab/baby",
  babies: "/usertab/baby",
  sports: "/usertab/sports",
};

function queryPromise(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

async function loadDynamicRoutes() {
  const routes = [...STATIC_PUBLIC_ROUTES];

  try {
    const genders = await queryPromise("SELECT name, is_active FROM genders");
    const activeGenderSet = new Set();
    for (const g of genders) {
      if (g.is_active) {
        const key = String(g.name || "").trim().toLowerCase();
        activeGenderSet.add(key);
        if (GENDER_ROUTE_MAP[key]) {
          routes.push({
            path: GENDER_ROUTE_MAP[key],
            changefreq: "weekly",
            priority: 0.8,
          });
        }
      }
    }

    const products = await queryPromise(
      `SELECT p.id, p.name, p.image_path, p.gender, p.updated_at, p.created_at
       FROM products p
       LEFT JOIN genders g ON LOWER(g.name) = LOWER(p.gender)
       WHERE p.is_active = 1 AND (g.is_active IS NULL OR g.is_active = 1)
       ORDER BY p.id DESC`
    );

    for (const p of products) {
      if (!p?.id) continue;
      const updated = p.updated_at || p.created_at;
      const imgLoc =
        p.image_path && /^https?:\/\//i.test(p.image_path)
          ? p.image_path.includes("cloudinary.com") && !p.image_path.includes("/f_auto")
            ? p.image_path.replace("/upload/", "/upload/f_auto,q_auto/")
            : p.image_path
          : null;
      routes.push({
        path: `/usertab/details/${p.id}`,
        lastModified: updated ? new Date(updated).toISOString() : undefined,
        changefreq: "weekly",
        priority: 0.7,
        images: imgLoc ? [{ loc: imgLoc, title: p.name || "Humming Tone Product" }] : [],
      });
    }
  } catch (err) {
    console.warn("[SEO Sitemap] Fallback to static routes:", err.message);
    for (const genderPath of ["/usertab/men", "/usertab/women", "/usertab/children", "/usertab/baby", "/usertab/sports"]) {
      routes.push({ path: genderPath, changefreq: "weekly", priority: 0.8 });
    }
  }

  return routes;
}

router.get("/robots.txt", (_req, res) => {
  const env = process.env.SEO_ENV || "production";
  const body = buildRobotsTxt(getSeoConfig(), { environment: env });
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.status(200).send(body);
});

router.get(["/sitemap.xml", "/sitemap-index.xml", "/sitemap-:page.xml"], async (req, res, next) => {
  try {
    const routes = await loadDynamicRoutes();
    const result = buildSitemap(routes, getSeoConfig());
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=1800");

    if (req.path === "/sitemap-index.xml" && result.indexXml) {
      return res.status(200).send(result.indexXml);
    }

    const cleanFile = req.path.replace(/^\/+/, "");
    const found = result.files.find((f) => f.filename === cleanFile) || result.files[0];
    if (!found) {
      return res.status(404).send("Sitemap not found");
    }
    return res.status(200).send(found.xml);
  } catch (err) {
    return next(err);
  }
});

// Serve IndexNow public verification key file when INDEXNOW_KEY is configured
router.get("/:keyFile", (req, res, next) => {
  const key = (process.env.INDEXNOW_KEY || "").trim();
  if (!key || req.params.keyFile !== `${key}.txt`) {
    return next();
  }
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.status(200).send(key);
});

module.exports = router;
