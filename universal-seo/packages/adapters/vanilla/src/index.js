import { serializeJsonLd } from "../../../core/src/schema.js";

const MANAGED_ATTR = "data-universal-seo";

function upsertMeta(doc, attrName, attrValue, content) {
  const head = doc.head;
  if (!head) return;
  const selector = `meta[${attrName}="${attrValue}"]`;
  const existing = Array.from(head.querySelectorAll(selector));

  if (!content) {
    for (const node of existing) node.remove();
    return;
  }

  let el = existing[0];
  if (!el) {
    el = doc.createElement("meta");
    el.setAttribute(attrName, attrValue);
    head.appendChild(el);
  }
  el.setAttribute("content", String(content));
  el.setAttribute(MANAGED_ATTR, "true");

  // Deduplicate if multiple existed in HTML before hydration
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
}

function upsertCanonical(doc, href) {
  const head = doc.head;
  if (!head) return;
  const existing = Array.from(head.querySelectorAll('link[rel="canonical"]'));
  if (!href) {
    for (const node of existing) node.remove();
    return;
  }
  let el = existing[0];
  if (!el) {
    el = doc.createElement("link");
    el.setAttribute("rel", "canonical");
    head.appendChild(el);
  }
  el.setAttribute("href", href);
  el.setAttribute(MANAGED_ATTR, "true");

  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
}

function syncAlternates(doc, alternates = []) {
  const head = doc.head;
  if (!head) return;
  const existing = Array.from(
    head.querySelectorAll(`link[rel="alternate"][${MANAGED_ATTR}="true"]`)
  );
  for (const node of existing) node.remove();

  for (const alt of alternates) {
    if (!alt?.hreflang || !alt?.href) continue;
    const link = doc.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", alt.hreflang);
    link.setAttribute("href", alt.href);
    link.setAttribute(MANAGED_ATTR, "true");
    head.appendChild(link);
  }
}

function syncJsonLd(doc, schemas = []) {
  const head = doc.head;
  if (!head) return;
  const existing = Array.from(
    head.querySelectorAll(`script[type="application/ld+json"][${MANAGED_ATTR}="true"]`)
  );
  for (const node of existing) node.remove();

  for (const schema of schemas) {
    if (!schema || typeof schema !== "object") continue;
    const script = doc.createElement("script");
    script.setAttribute("type", "application/ld+json");
    script.setAttribute(MANAGED_ATTR, "true");
    script.textContent = serializeJsonLd(schema);
    head.appendChild(script);
  }
}

export function applyDomSeo(resolvedSeo, doc = typeof document !== "undefined" ? document : null) {
  if (!doc || !resolvedSeo) return;

  if (doc.documentElement && resolvedSeo.locale) {
    doc.documentElement.setAttribute("lang", resolvedSeo.locale);
  }
  if (resolvedSeo.title) {
    doc.title = resolvedSeo.title;
  }

  upsertMeta(doc, "name", "description", resolvedSeo.description);
  upsertMeta(doc, "name", "robots", resolvedSeo.robotsContent);
  upsertCanonical(doc, resolvedSeo.canonical);

  upsertMeta(doc, "property", "og:type", resolvedSeo.ogType);
  upsertMeta(doc, "property", "og:title", resolvedSeo.ogTitle);
  upsertMeta(doc, "property", "og:description", resolvedSeo.ogDescription);
  upsertMeta(doc, "property", "og:url", resolvedSeo.ogUrl);
  upsertMeta(doc, "property", "og:image", resolvedSeo.ogImage);

  upsertMeta(doc, "name", "twitter:card", resolvedSeo.twitterCard);
  upsertMeta(doc, "name", "twitter:title", resolvedSeo.twitterTitle);
  upsertMeta(doc, "name", "twitter:description", resolvedSeo.twitterDescription);
  upsertMeta(doc, "name", "twitter:image", resolvedSeo.twitterImage);

  syncAlternates(doc, resolvedSeo.alternates);
  syncJsonLd(doc, resolvedSeo.jsonLd);
}
