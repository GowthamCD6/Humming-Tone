/**
 * Typed JSON-LD builders & XSS-safe serialization.
 * Only verified visible facts should be passed; builders omit missing optional fields
 * and never fabricate ratings, review counts, addresses, or awards.
 */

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
  if (!data.name || !data.url) {
    throw new Error("organizationSchema requires verified name and url.");
  }

  const schema = cleanObject({
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": data.id || `${String(data.url).replace(/\/+$/, "")}#organization`,
    name: data.name,
    alternateName: data.alternateName,
    url: data.url,
    logo: data.logo
      ? {
          "@type": "ImageObject",
          url: data.logo,
        }
      : undefined,
    image: Array.isArray(data.images) ? data.images.filter(Boolean) : data.image,
    email: data.email,
    telephone: data.telephone,
    sameAs: Array.isArray(data.sameAs) ? data.sameAs.filter(Boolean) : undefined,
  });

  if (data.address && typeof data.address === "object" && data.address.streetAddress) {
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
  if (!data.name || !data.url) {
    throw new Error("websiteSchema requires verified name and url.");
  }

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
    publisher: {
      "@id": data.publisherId || `${baseUrl}#organization`,
    },
  });
}

export function webPageSchema(data = {}) {
  if (!data.name || !data.url) {
    throw new Error("webPageSchema requires name and url.");
  }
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

export function articleSchema(data = {}) {
  if (!data.headline || !data.url || !data.datePublished || !data.authorName) {
    throw new Error("articleSchema requires headline, url, datePublished, and authorName.");
  }
  return cleanObject({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: data.headline,
    description: data.description,
    datePublished: data.datePublished,
    dateModified: data.dateModified || data.datePublished,
    image: Array.isArray(data.images) ? data.images.filter(Boolean) : data.image,
    author: {
      "@type": "Person",
      name: data.authorName,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": data.url,
    },
  });
}

export function productSchema(data = {}) {
  if (!data.name || !data.url) {
    throw new Error("productSchema requires verified product name and url.");
  }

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
    brand: data.brand
      ? {
          "@type": "Brand",
          name: data.brand,
        }
      : undefined,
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

  // Strictly include aggregateRating ONLY when verified reviews exist (> 0)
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
  const validItems = items.filter((item) => item && item.name);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: validItems.map((item, idx) =>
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
  if (!data.name || !data.url || !data.address?.streetAddress) {
    throw new Error("localBusinessSchema requires verified name, url, and address.");
  }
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
      streetAddress: data.address.streetAddress,
      addressLocality: data.address.addressLocality,
      addressRegion: data.address.addressRegion,
      postalCode: data.address.postalCode,
      addressCountry: data.address.addressCountry,
    }),
  });
}
