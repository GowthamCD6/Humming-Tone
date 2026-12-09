import { normalizeUrl } from "./urls.js";
import { formatRobots } from "./robots.js";
import { resolveCanonical } from "./canonical.js";

export function applyTitleTemplate(title, template = "%s") {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) return "";
  if (!template || !template.includes("%s")) return cleanTitle;
  // Avoid double-appending site brand suffix if title already ends with it
  const parts = template.split("%s");
  const suffix = (parts[1] || "").trim();
  if (suffix && cleanTitle.toLowerCase().endsWith(suffix.toLowerCase())) {
    return cleanTitle;
  }
  return template.replace("%s", cleanTitle);
}

export function resolvePageSEO(config, page = {}, options = {}) {
  const environment = options.environment || "production";
  const envPolicy = config.environments?.[environment];
  const envIndexable = envPolicy ? envPolicy.indexable !== false : environment === "production";

  const rawTitle = (page.title && String(page.title).trim()) || config.defaultTitle;
  const title = applyTitleTemplate(rawTitle, page.rawTitle ? "%s" : config.titleTemplate);
  const description = (page.description && String(page.description).trim()) || config.defaultDescription;

  const targetUrl = page.url || page.path || "/";
  const { canonical } = resolveCanonical(
    targetUrl,
    { canonical: page.canonical },
    config
  );

  const requestedRobots = page.robots || { index: true, follow: true };
  const effectiveRobots = envIndexable
    ? {
        index: requestedRobots.index !== false,
        follow: requestedRobots.follow !== false,
        noarchive: Boolean(requestedRobots.noarchive),
        nosnippet: Boolean(requestedRobots.nosnippet),
        noimageindex: Boolean(requestedRobots.noimageindex),
        maxSnippet: requestedRobots.maxSnippet,
        maxImagePreview: requestedRobots.maxImagePreview || "large",
      }
    : {
        index: false,
        follow: false,
        noarchive: true,
      };

  const ogImageRaw = page.ogImage || config.defaultSocialImage;
  const ogImage = ogImageRaw
    ? normalizeUrl(ogImageRaw, {
        siteUrl: config.siteUrl,
        preferredHost: config.preferredHost,
        trailingSlash: false,
      })
    : undefined;

  const alternates = Array.isArray(page.alternates)
    ? page.alternates
        .filter((alt) => alt && alt.hreflang && alt.href)
        .map((alt) => ({
          hreflang: String(alt.hreflang).trim(),
          href: normalizeUrl(alt.href, {
            siteUrl: config.siteUrl,
            preferredHost: config.preferredHost,
            trailingSlash: Boolean(config.trailingSlash),
          }),
        }))
    : [];

  return {
    title,
    rawTitle,
    description,
    canonical,
    locale: page.locale || config.defaultLocale || "en",
    robots: effectiveRobots,
    robotsContent: formatRobots(effectiveRobots),
    ogType: page.ogType || "website",
    ogTitle: (page.ogTitle && String(page.ogTitle).trim()) || rawTitle,
    ogDescription: (page.ogDescription && String(page.ogDescription).trim()) || description,
    ogUrl: canonical,
    ogImage,
    twitterCard: page.twitterCard || (ogImage ? "summary_large_image" : "summary"),
    twitterTitle: (page.ogTitle && String(page.ogTitle).trim()) || rawTitle,
    twitterDescription: (page.ogDescription && String(page.ogDescription).trim()) || description,
    twitterImage: ogImage,
    alternates,
    jsonLd: Array.isArray(page.jsonLd) ? page.jsonLd.filter(Boolean) : [],
  };
}
