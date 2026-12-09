import { SITE_ASSETS } from "../utils/siteAssets";

const PRODUCTION_SITE_URL = "https://www.hummingtone.com";

export function detectEnvironment() {
  if (typeof window === "undefined") {
    return import.meta.env?.MODE === "production" ? "production" : "preview";
  }
  const host = window.location.hostname.toLowerCase();
  if (host === "hummingtone.com" || host === "www.hummingtone.com") {
    return "production";
  }
  return "preview";
}

export const seoConfig = {
  siteUrl: (typeof import.meta !== "undefined" && import.meta.env?.VITE_SITE_URL) || PRODUCTION_SITE_URL,
  preferredHost: "www.hummingtone.com",
  defaultLocale: "en",
  defaultTitle: "Humming Tone | Contemporary Apparel & Bespoke Atelier",
  titleTemplate: "%s | Humming Tone",
  defaultDescription:
    "Explore Humming Tone's curated apparel collections for Men, Women, Children, Baby, Sports, and our bespoke Custom Apparel Studio.",
  defaultSocialImage: SITE_ASSETS.homeHero,
  trailingSlash: false,
  canonicalQueryAllowlist: [],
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
    development: { indexable: false },
  },
};

export function getCanonicalSiteUrl() {
  return seoConfig.siteUrl.replace(/\/+$/, "");
}
