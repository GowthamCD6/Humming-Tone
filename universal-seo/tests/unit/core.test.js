import test from "node:test";
import assert from "node:assert/strict";
import {
  validateConfig,
  normalizeUrl,
  formatRobots,
  buildRobotsTxt,
  resolveCanonical,
  resolvePageSEO,
  applyTitleTemplate,
  organizationSchema,
  websiteSchema,
  articleSchema,
  productSchema,
  breadcrumbSchema,
  localBusinessSchema,
  serializeJsonLd,
  buildSitemap,
  auditPage,
} from "../../packages/core/src/index.js";

const prodConfig = {
  siteUrl: "https://hummingtone.com",
  preferredHost: "hummingtone.com",
  defaultLocale: "en",
  defaultTitle: "Humming Tone | Apparel Store",
  titleTemplate: "%s | Humming Tone",
  defaultDescription: "Curated contemporary apparel and bespoke custom clothing.",
  defaultSocialImage: "/social/default.png",
  trailingSlash: false,
  robots: {
    allow: ["/"],
    disallow: ["/admin/", "/usertab/checkout"],
    sitemapPath: "/sitemap.xml",
  },
  environments: {
    production: { indexable: true },
    preview: { indexable: false },
  },
};

test("validateConfig rejects placeholder or non-HTTPS URLs in production and accepts valid config", () => {
  const badPlaceholder = validateConfig({
    ...prodConfig,
    siteUrl: "https://www.example.test",
    preferredHost: "www.example.test",
  });
  assert.equal(badPlaceholder.valid, false);
  assert.ok(badPlaceholder.errors.some((e) => e.includes("placeholder")));

  const badHttp = validateConfig({ ...prodConfig, siteUrl: "http://hummingtone.com" });
  assert.equal(badHttp.valid, false);

  const badCreds = validateConfig({
    ...prodConfig,
    siteUrl: "https://user:pass@hummingtone.com",
  });
  assert.equal(badCreds.valid, false);

  const good = validateConfig(prodConfig, { environment: "production" });
  assert.equal(good.valid, true);
  assert.equal(good.normalized.siteUrl, "https://hummingtone.com");
});

test("normalizeUrl normalizes relative URLs, strips tracking params, and enforces trailing slash policy", () => {
  const url = normalizeUrl("/usertab/details/12/?utm_source=ig&b=2&a=1#frag", {
    siteUrl: "https://hummingtone.com",
    trailingSlash: false,
  });
  assert.equal(url, "https://hummingtone.com/usertab/details/12?a=1&b=2");

  assert.throws(() => normalizeUrl("https://user:secret@hummingtone.com/x", { siteUrl: "https://hummingtone.com" }));
});

test("preview environment forces noindex and disallows robots without exposing sitemap", () => {
  const previewSeo = resolvePageSEO(
    prodConfig,
    { title: "Featured", path: "/usertab/featured-products" },
    { environment: "preview" }
  );
  assert.equal(previewSeo.robotsContent, "noindex,nofollow,noarchive");

  const previewRobots = buildRobotsTxt(prodConfig, { environment: "preview" });
  assert.match(previewRobots, /Disallow: \//);
  assert.doesNotMatch(previewRobots, /Sitemap:/);

  const prodRobots = buildRobotsTxt(prodConfig, { environment: "production" });
  assert.match(prodRobots, /Disallow: \/admin\//);
  assert.match(prodRobots, /Sitemap: https:\/\/hummingtone\.com\/sitemap\.xml/);
});

test("resolvePageSEO resolves route title, canonical, and prevents double title suffix", () => {
  assert.equal(applyTitleTemplate("Men's Collection", "%s | Humming Tone"), "Men's Collection | Humming Tone");
  assert.equal(applyTitleTemplate("Men's Collection | Humming Tone", "%s | Humming Tone"), "Men's Collection | Humming Tone");

  const resolved = resolvePageSEO(prodConfig, {
    title: "Classic Tee",
    description: "Tailored heavy cotton tee.",
    path: "/usertab/product/42",
    canonical: "/usertab/details/42",
  });
  assert.equal(resolved.canonical, "https://hummingtone.com/usertab/details/42");
  assert.equal(resolved.robotsContent, "index,follow,max-image-preview:large");
});

test("resolveCanonical detects canonical conflicts with redirect targets and sitemaps", () => {
  const res = resolveCanonical(
    "https://hummingtone.com/old",
    {
      canonical: "https://hummingtone.com/old",
      redirectTarget: "https://hummingtone.com/new",
      sitemapUrl: "https://hummingtone.com/new",
    },
    prodConfig
  );
  assert.equal(res.issues.filter((i) => i.ruleId === "CANONICAL_CONFLICT").length, 2);
});

test("JSON-LD builders omit unverified ratings and escape unsafe script characters", () => {
  const prodNoReviews = productSchema({
    name: "</script><script>alert(1)</script> Cotton Shirt",
    url: "https://hummingtone.com/usertab/details/9",
    price: 1299,
    currency: "INR",
    inStock: true,
    reviewCount: 0,
    ratingValue: 0,
  });
  assert.equal(prodNoReviews.aggregateRating, undefined);
  assert.equal(prodNoReviews.offers.price, "1299.00");

  const serialized = serializeJsonLd(prodNoReviews);
  assert.doesNotMatch(serialized, /<\/script>/);
  assert.match(serialized, /\\u003c\/script\\u003e/);

  const prodWithReviews = productSchema({
    name: "Tailored Polo",
    url: "https://hummingtone.com/usertab/details/10",
    price: 1499,
    reviewCount: 14,
    ratingValue: 4.8,
  });
  assert.deepEqual(prodWithReviews.aggregateRating, {
    "@type": "AggregateRating",
    ratingValue: 4.8,
    reviewCount: 14,
  });

  const org = organizationSchema({ name: "Humming Tone", url: "https://hummingtone.com" });
  const web = websiteSchema({ name: "Humming Tone", url: "https://hummingtone.com" });
  const art = articleSchema({
    headline: "Craftsmanship Guide",
    url: "https://hummingtone.com/guides/craft",
    datePublished: "2026-11-01",
    authorName: "Editorial Team",
  });
  const crumbs = breadcrumbSchema([{ name: "Home", url: "https://hummingtone.com/usertab/home" }]);
  const local = localBusinessSchema({
    name: "Humming Tone Atelier",
    url: "https://hummingtone.com",
    address: { streetAddress: "49 Rayapuram West St", addressLocality: "Tirupur", addressCountry: "IN" },
  });
  assert.equal(org["@type"], "Organization");
  assert.equal(web["@type"], "WebSite");
  assert.equal(art["@type"], "Article");
  assert.equal(crumbs.itemListElement[0].position, 1);
  assert.equal(local["@type"], "ClothingStore");
});

test("buildSitemap includes only canonical 200 indexable public URLs and excludes noindex/private/non-canonical", () => {
  const routes = [
    { path: "/usertab/home", status: 200, isPublic: true, seo: { title: "Home", robots: { index: true } } },
    { path: "/usertab/details/1&special", status: 200, isPublic: true, lastModified: "2026-12-01T10:00:00Z", seo: { title: "Item 1" } },
    { path: "/usertab/product/1", status: 200, isPublic: true, seo: { title: "Item 1 Alias", canonical: "/usertab/details/1", robots: { index: true } } },
    { path: "/usertab/checkout", status: 200, isPublic: false, seo: { title: "Checkout", robots: { index: false } } },
    { path: "/admin/dashboard", status: 200, isPublic: false, seo: { title: "Admin", robots: { index: false } } },
    { path: "/missing", status: 404, isPublic: true, seo: { title: "Missing" } },
    { path: "/external", status: 200, isPublic: true, seo: { title: "Offsite", canonical: "https://other.example/x" } },
  ];

  const res = buildSitemap(routes, prodConfig);
  assert.equal(res.files.length, 1);
  const xml = res.files[0].xml;
  assert.match(xml, /https:\/\/hummingtone\.com\/usertab\/home/);
  assert.match(xml, /2026-12-01T10:00:00\.000Z/);
  assert.doesNotMatch(xml, /checkout/);
  assert.doesNotMatch(xml, /admin/);
  assert.doesNotMatch(xml, /missing/);
  assert.doesNotMatch(xml, /product\/1/);
  assert.doesNotMatch(xml, /other\.example/);
});

test("buildSitemap splits large URL sets and generates sitemapindex", () => {
  const routes = [
    { path: "/a", seo: { title: "A" } },
    { path: "/b", seo: { title: "B" } },
    { path: "/c", seo: { title: "C" } },
  ];
  const cfg = { ...prodConfig, sitemap: { ...prodConfig.sitemap, maxUrlsPerFile: 2 } };
  const res = buildSitemap(routes, cfg);
  assert.equal(res.files.length, 2);
  assert.ok(res.indexXml.includes("<sitemapindex"));
  assert.ok(res.indexXml.includes("sitemap-1.xml"));
  assert.ok(res.indexXml.includes("sitemap-2.xml"));
});

test("auditPage flags HTTP errors, missing titles/descriptions/canonicals, noindex on public pages, broken links, and invalid JSON-LD", () => {
  const indexableIssues = auditPage({
    url: "https://hummingtone.com/bad",
    status: 500,
    isPublic: true,
    contentType: "text/html",
    htmlPresent: true,
    title: "",
    description: "",
    robots: "index,follow",
    canonicals: [],
    headings: [{ level: 2, text: "Sub" }],
    images: [{ src: "/a.png" }],
    jsonLdRaw: ["{bad json"],
    brokenInternalLinks: ["/broken"],
    jsContentMissing: true,
  });

  const ids = new Set(indexableIssues.map((i) => i.ruleId));
  assert.ok(ids.has("HTTP_STATUS_ERROR"));
  assert.ok(ids.has("META_TITLE_MISSING"));
  assert.ok(ids.has("META_DESCRIPTION_MISSING"));
  assert.ok(ids.has("CANONICAL_MISSING"));
  assert.ok(ids.has("IMAGE_ALT_MISSING"));
  assert.ok(ids.has("HEADING_HIERARCHY"));
  assert.ok(ids.has("JSONLD_INVALID"));
  assert.ok(ids.has("BROKEN_INTERNAL_LINK"));
  assert.ok(ids.has("JS_CONTENT_MISSING"));

  const noindexIssues = auditPage({
    url: "https://hummingtone.com/public-hidden",
    status: 200,
    isPublic: true,
    contentType: "text/html",
    htmlPresent: true,
    title: "Hidden Public Page",
    robots: "noindex,nofollow",
  });
  assert.ok(noindexIssues.some((i) => i.ruleId === "ROBOTS_NOINDEX_PUBLIC"));
});

test("formatRobots outputs accurate token combinations", () => {
  assert.equal(formatRobots({ index: true, follow: true, maxImagePreview: "large" }), "index,follow,max-image-preview:large");
  assert.equal(formatRobots({ index: false, follow: false, noarchive: true }), "noindex,nofollow,noarchive");
});
