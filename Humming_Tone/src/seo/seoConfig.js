import { SITE_ASSETS } from "../utils/siteAssets";
import { organizationSchema, websiteSchema, localBusinessSchema } from "./core";

const PRODUCTION_SITE_URL = "https://www.hummingtone.com";

export const DEFAULT_STORE_INFO = {
  brandName: "Humming Tone",
  alternateName: "Humming & Tone",
  description:
    "Explore Humming Tone's curated apparel collections for Men, Women, Children, Baby, Sports, and our bespoke Custom Apparel Studio.",
  email: "Hummingtone.support@gmail.com",
  phone: "+91 9943724656",
  address: "Municipal Layout 5th Street, Perichipalayam, Tirupur - 641604, Tamil Nadu.",
  social: [
    "https://facebook.com",
    "https://instagram.com",
    "https://pinterest.com",
    "https://twitter.com",
  ],
};

export function parseStoreAddress(rawAddress) {
  const text = String(rawAddress || DEFAULT_STORE_INFO.address).trim();
  const pinMatch = text.match(/(\d{3}\s?\d{3})/);
  const postalCode = pinMatch ? pinMatch[1].replace(/\s+/g, "") : "641604";

  const parts = text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let addressLocality = "Tirupur";
  let addressRegion = "Tamil Nadu";
  const streetParts = [];

  for (const part of parts) {
    if (/tamil\s*nadu/i.test(part)) {
      addressRegion = "Tamil Nadu";
    } else if (/tirupur/i.test(part)) {
      addressLocality = "Tirupur";
    } else {
      streetParts.push(part);
    }
  }

  return {
    streetAddress: streetParts.join(", ") || "Municipal Layout 5th Street, Perichipalayam",
    addressLocality,
    addressRegion,
    postalCode,
    addressCountry: "IN",
  };
}

export function buildStoreBusinessSchemas(siteContent) {
  const siteUrl = getCanonicalSiteUrl();
  const footer = siteContent?.footer || {};
  const company = footer.company || {};
  const socialLinks = Object.values(footer.social || {}).filter(
    (u) => typeof u === "string" && /^https?:\/\//i.test(u)
  );

  const brandName = footer.brandName || DEFAULT_STORE_INFO.brandName;
  const email = company.email || DEFAULT_STORE_INFO.email;
  const telephone = company.phone || DEFAULT_STORE_INFO.phone;
  const address = parseStoreAddress(company.address || DEFAULT_STORE_INFO.address);
  const storeImages = [SITE_ASSETS.homeHero, SITE_ASSETS.craftsmanship, SITE_ASSETS.logo];

  return [
    organizationSchema({
      name: "Humming Tone",
      alternateName: brandName !== "Humming Tone" ? brandName : DEFAULT_STORE_INFO.alternateName,
      url: siteUrl,
      logo: SITE_ASSETS.logo,
      images: storeImages,
      email,
      telephone,
      address,
      sameAs: socialLinks.length > 0 ? socialLinks : DEFAULT_STORE_INFO.social,
    }),
    localBusinessSchema({
      name: brandName,
      url: siteUrl,
      image: storeImages,
      email,
      telephone,
      address,
    }),
    websiteSchema({
      name: "Humming Tone",
      alternateName: DEFAULT_STORE_INFO.alternateName,
      url: siteUrl,
      description: footer.description || DEFAULT_STORE_INFO.description,
    }),
  ];
}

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
  defaultDescription: DEFAULT_STORE_INFO.description,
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
