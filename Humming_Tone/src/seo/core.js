/**
 * Standalone synced copy of @universal-seo/core for isolated Vercel deployment (rootDir: Humming_Tone).
 * Source of truth: universal-seo/packages/core/src/*
 */

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
]);

function assertNoCredentials(parsedUrl, rawInput) {
  if (parsedUrl.username || parsedUrl.password) {
    throw new Error(`Credential-bearing URLs are forbidden in SEO policy: ${rawInput}`);
  }
}

export function normalizeUrl(input, policy = {}) {
  const {
    siteUrl,
    preferredHost,
    trailingSlash = false,
    allowedQueryParams = null,
    stripHash = true,
  } = policy;

  if (typeof input !== "string" || !input.trim()) {
    throw new Error("URL input must be a non-empty string.");
  }
  if (!siteUrl || typeof siteUrl !== "string") {
    throw new Error("policy.siteUrl is required for URL normalization.");
  }

  const base = new URL(siteUrl);
  assertNoCredentials(base, siteUrl);

  const trimmed = input.trim();
  const parsed = new URL(trimmed, base.origin);
  assertNoCredentials(parsed, input);

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported protocol "${parsed.protocol}" in URL: ${input}`);
  }

  const isRelativeInput = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (isRelativeInput || parsed.hostname.toLowerCase() === base.hostname.toLowerCase()) {
    parsed.protocol = base.protocol;
    parsed.hostname = (preferredHost || base.hostname).toLowerCase();
    parsed.port = base.port;
  } else if (
    preferredHost &&
    parsed.hostname.toLowerCase().replace(/^www\./, "") ===
      preferredHost.toLowerCase().replace(/^www\./, "")
  ) {
    parsed.protocol = base.protocol;
    parsed.hostname = preferredHost.toLowerCase();
    parsed.port = base.port;
  }

  let pathname = parsed.pathname.replace(/\/{2,}/g, "/");
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  if (pathname.length > 1) {
    const hasFileExt = /\.[a-zA-Z0-9]{1,8}$/.test(pathname);
    if (trailingSlash && !hasFileExt && !pathname.endsWith("/")) {
      pathname = `${pathname}/`;
    } else if (!trailingSlash && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
  }
  parsed.pathname = pathname;

  const nextParams = new URLSearchParams();
  const sortedEntries = Array.from(parsed.searchParams.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  for (const [key, val] of sortedEntries) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) continue;
    if (Array.isArray(allowedQueryParams) && !allowedQueryParams.includes(key)) continue;
    nextParams.append(key, val);
  }
  const searchStr = nextParams.toString();
  parsed.search = searchStr ? `?${searchStr}` : "";

  if (stripHash) parsed.hash = "";
  return parsed.toString();
}

export function formatRobots(policy = {}) {
  const index = policy.index !== false;
  const follow = policy.follow !== false;
  const tokens = [index ? "index" : "noindex", follow ? "follow" : "nofollow"];
  if (policy.noarchive) tokens.push("noarchive");
  if (policy.nosnippet) tokens.push("nosnippet");
  if (policy.noimageindex) tokens.push("noimageindex");
  if (typeof policy.maxSnippet === "number") tokens.push(`max-snippet:${policy.maxSnippet}`);
  if (policy.maxImagePreview) tokens.push(`max-image-preview:${policy.maxImagePreview}`);
  return tokens.join(",");
}

export function applyTitleTemplate(title, template = "%s") {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) return "";
  if (!template || !template.includes("%s")) return cleanTitle;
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

  const targetUrl = page.canonical || page.url || page.path || "/";
  const canonical = normalizeUrl(targetUrl, {
    siteUrl: config.siteUrl,
    preferredHost: config.preferredHost,
    trailingSlash: Boolean(config.trailingSlash),
    allowedQueryParams: config.canonicalQueryAllowlist || [],
  });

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
    : { index: false, follow: false, noarchive: true };

  const ogImageRaw = page.ogImage || config.defaultSocialImage;
  const ogImage = ogImageRaw
    ? normalizeUrl(ogImageRaw, {
        siteUrl: config.siteUrl,
        preferredHost: config.preferredHost,
        trailingSlash: false,
      })
    : undefined;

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
    alternates: Array.isArray(page.alternates) ? page.alternates : [],
    jsonLd: Array.isArray(page.jsonLd) ? page.jsonLd.filter(Boolean) : [],
  };
}

export function serializeJsonLd(payload) {
  return JSON.stringify(payload)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function cleanObject(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out;
}

export function organizationSchema(data = {}) {
  const schema = cleanObject({
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": data.id || `${String(data.url).replace(/\/+$/, "")}#organization`,
    name: data.name,
    alternateName: data.alternateName,
    url: data.url,
    logo: data.logo ? { "@type": "ImageObject", url: data.logo } : undefined,
    image: Array.isArray(data.images) ? data.images.filter(Boolean) : data.image,
    email: data.email,
    telephone: data.telephone,
    sameAs: Array.isArray(data.sameAs) ? data.sameAs.filter(Boolean) : undefined,
  });
  if (data.address?.streetAddress) {
    schema.address = cleanObject({
      "@type": "PostalAddress",
      streetAddress: data.address.streetAddress,
      addressLocality: data.address.addressLocality,
      addressRegion: data.address.addressRegion,
      postalCode: data.address.postalCode,
      addressCountry: data.address.addressCountry,
    });
  }
  return schema;
}

export function websiteSchema(data = {}) {
  const baseUrl = String(data.url).replace(/\/+$/, "");
  return cleanObject({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": data.id || `${baseUrl}#website`,
    name: data.name,
    alternateName: data.alternateName,
    url: data.url,
    description: data.description,
    inLanguage: data.inLanguage || "en",
    publisher: { "@id": data.publisherId || `${baseUrl}#organization` },
  });
}

export function webPageSchema(data = {}) {
  return cleanObject({
    "@context": "https://schema.org",
    "@type": data.type || "WebPage",
    "@id": data.id || `${data.url}#webpage`,
    url: data.url,
    name: data.name,
    description: data.description,
    inLanguage: data.inLanguage || "en",
    isPartOf: data.websiteUrl
      ? { "@id": `${String(data.websiteUrl).replace(/\/+$/, "")}#website` }
      : undefined,
  });
}

export function productSchema(data = {}) {
  const schema = cleanObject({
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${data.url}#product`,
    name: data.name,
    description: data.description,
    sku: data.sku,
    category: data.category,
    color: data.color,
    material: data.material,
    image: Array.isArray(data.images) ? data.images.filter(Boolean) : data.image,
    brand: data.brand ? { "@type": "Brand", name: data.brand } : undefined,
  });

  if (data.price != null && !Number.isNaN(Number(data.price)) && Number(data.price) >= 0) {
    schema.offers = cleanObject({
      "@type": "Offer",
      url: data.url,
      priceCurrency: data.currency || "INR",
      price: Number(data.price).toFixed(2),
      availability:
        data.inStock === false
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    });
  }

  const reviewCount = Number(data.reviewCount || 0);
  const ratingValue = Number(data.ratingValue || 0);
  if (reviewCount > 0 && ratingValue > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(ratingValue.toFixed(1)),
      reviewCount,
    };
  }

  return schema;
}

export function breadcrumbSchema(items = []) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items
      .filter((item) => item && item.name)
      .map((item, idx) =>
        cleanObject({
          "@type": "ListItem",
          position: idx + 1,
          name: item.name,
          item: item.url,
        })
      ),
  };
}

export function localBusinessSchema(data = {}) {
  return cleanObject({
    "@context": "https://schema.org",
    "@type": data.type || "ClothingStore",
    "@id": `${String(data.url).replace(/\/+$/, "")}#localbusiness`,
    name: data.name,
    url: data.url,
    image: data.image,
    telephone: data.telephone,
    email: data.email,
    address: cleanObject({
      "@type": "PostalAddress",
      streetAddress: data.address?.streetAddress,
      addressLocality: data.address?.addressLocality,
      addressRegion: data.address?.addressRegion,
      postalCode: data.address?.postalCode,
      addressCountry: data.address?.addressCountry,
    }),
  });
}
