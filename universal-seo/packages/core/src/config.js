import { normalizeUrl } from "./urls.js";

const PLACEHOLDER_HOST_PATTERNS = [
  /\.test$/i,
  /\.example$/i,
  /\.invalid$/i,
  /\.localhost$/i,
  /^localhost$/i,
  /^127\.0\.0\.1$/,
  /^example\.com$/i,
];

function isPlaceholderHost(hostname) {
  return PLACEHOLDER_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

export function validateConfig(config, options = {}) {
  const errors = [];
  const warnings = [];
  const environment = options.environment || "production";
  const isProd = environment === "production";

  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return {
      valid: false,
      errors: ["SEO configuration must be a non-null plain object."],
      warnings,
      normalized: null,
    };
  }

  if (typeof config.siteUrl !== "string" || !config.siteUrl.trim()) {
    errors.push("config.siteUrl is required.");
  }

  let parsedSite = null;
  if (config.siteUrl) {
    try {
      parsedSite = new URL(config.siteUrl.trim());
      if (parsedSite.username || parsedSite.password) {
        errors.push("config.siteUrl must not contain credentials.");
      }
      if (isProd && parsedSite.protocol !== "https:") {
        errors.push("Production config.siteUrl must use HTTPS.");
      }
      if (!isProd && parsedSite.protocol !== "http:" && parsedSite.protocol !== "https:") {
        errors.push("config.siteUrl must use http: or https: protocol.");
      }
      if (isProd && isPlaceholderHost(parsedSite.hostname)) {
        errors.push(
          `Production config.siteUrl cannot use a placeholder or local host (${parsedSite.hostname}).`
        );
      }
      if (parsedSite.pathname && parsedSite.pathname !== "/") {
        warnings.push("config.siteUrl should be an origin without a base path.");
      }
    } catch {
      errors.push(`config.siteUrl is malformed: ${config.siteUrl}`);
    }
  }

  if (typeof config.defaultTitle !== "string" || !config.defaultTitle.trim()) {
    errors.push("config.defaultTitle must be a non-empty string.");
  }
  if (typeof config.defaultDescription !== "string" || !config.defaultDescription.trim()) {
    errors.push("config.defaultDescription must be a non-empty string.");
  }

  if (config.preferredHost && parsedSite) {
    const cleanPref = String(config.preferredHost).trim().toLowerCase();
    if (cleanPref.includes("/") || cleanPref.includes("://") || cleanPref.includes("@")) {
      errors.push("config.preferredHost must be a bare hostname without scheme or path.");
    } else if (isProd && isPlaceholderHost(cleanPref)) {
      errors.push(`Production config.preferredHost cannot be placeholder (${cleanPref}).`);
    }
  }

  const maxUrlsPerFile = config.sitemap?.maxUrlsPerFile ?? 45000;
  if (typeof maxUrlsPerFile !== "number" || maxUrlsPerFile < 1 || maxUrlsPerFile > 50000) {
    errors.push("config.sitemap.maxUrlsPerFile must be between 1 and 50000.");
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      normalized: null,
    };
  }

  const normalizedOrigin = `${parsedSite.protocol}//${(
    config.preferredHost || parsedSite.host
  ).toLowerCase()}`;

  const normalized = {
    siteUrl: normalizedOrigin,
    preferredHost: (config.preferredHost || parsedSite.hostname).toLowerCase(),
    defaultLocale: config.defaultLocale || "en",
    defaultTitle: config.defaultTitle.trim(),
    titleTemplate: config.titleTemplate || "%s",
    defaultDescription: config.defaultDescription.trim(),
    defaultSocialImage: config.defaultSocialImage
      ? normalizeUrl(config.defaultSocialImage, {
          siteUrl: normalizedOrigin,
          trailingSlash: false,
        })
      : undefined,
    trailingSlash: Boolean(config.trailingSlash),
    canonicalQueryAllowlist: Array.isArray(config.canonicalQueryAllowlist)
      ? config.canonicalQueryAllowlist
      : [],
    sitemap: {
      enabled: config.sitemap?.enabled !== false,
      path: config.sitemap?.path || "/sitemap.xml",
      includeLastModified: config.sitemap?.includeLastModified !== false,
      maxUrlsPerFile,
    },
    robots: {
      allow: Array.isArray(config.robots?.allow) ? config.robots.allow : ["/"],
      disallow: Array.isArray(config.robots?.disallow)
        ? config.robots.disallow
        : ["/admin/", "/account/"],
      sitemapPath: config.robots?.sitemapPath || config.sitemap?.path || "/sitemap.xml",
    },
    environments: config.environments || {
      production: { indexable: true },
      preview: { indexable: false },
      staging: { indexable: false },
      development: { indexable: false },
    },
  };

  return {
    valid: true,
    errors,
    warnings,
    normalized,
  };
}
