import { useEffect, useMemo } from "react";
import { resolvePageSEO, serializeJsonLd } from "./core";
import { seoConfig, detectEnvironment } from "./seoConfig";

const MANAGED_ATTR = "data-universal-seo";

function upsertMeta(doc, attrName, attrValue, content) {
  const head = doc.head;
  if (!head) return;
  const existing = Array.from(head.querySelectorAll(`meta[${attrName}="${attrValue}"]`));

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

function applyDomSeo(resolved) {
  if (typeof document === "undefined" || !resolved) return;

  if (document.documentElement && resolved.locale) {
    document.documentElement.setAttribute("lang", resolved.locale);
  }
  if (resolved.title) {
    document.title = resolved.title;
  }

  upsertMeta(document, "name", "description", resolved.description);
  upsertMeta(document, "name", "robots", resolved.robotsContent);
  upsertCanonical(document, resolved.canonical);

  upsertMeta(document, "property", "og:type", resolved.ogType);
  upsertMeta(document, "property", "og:title", resolved.ogTitle);
  upsertMeta(document, "property", "og:description", resolved.ogDescription);
  upsertMeta(document, "property", "og:url", resolved.ogUrl);
  upsertMeta(document, "property", "og:image", resolved.ogImage);

  upsertMeta(document, "name", "twitter:card", resolved.twitterCard);
  upsertMeta(document, "name", "twitter:title", resolved.twitterTitle);
  upsertMeta(document, "name", "twitter:description", resolved.twitterDescription);
  upsertMeta(document, "name", "twitter:image", resolved.twitterImage);

  syncJsonLd(document, resolved.jsonLd);
}

export function useSeo(page) {
  const serialized = JSON.stringify(page || {});
  const env = detectEnvironment();

  const resolved = useMemo(() => {
    return resolvePageSEO(seoConfig, JSON.parse(serialized), { environment: env });
  }, [serialized, env]);

  useEffect(() => {
    applyDomSeo(resolved);
  }, [resolved]);

  return resolved;
}
