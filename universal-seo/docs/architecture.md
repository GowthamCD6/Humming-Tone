# Universal SEO Architecture & Integration Guide

## Layer Separation

1. **Core (`@universal-seo/core`)**: Pure JavaScript functions with zero DOM globals (`window`, `document`), zero framework imports, and zero `process.env` reads. Handles configuration validation, URL normalization, canonical conflict checking, robots formatting, JSON-LD construction & XSS-safe serialization, sitemap building/splitting, and deterministic/heuristic page auditing.
2. **Adapters (`@universal-seo/adapter-react`, `node`, `vanilla`)**: Thin integration bridges that bind resolved SEO objects into React `<head>` updates (`<SeoHead />`), Express/Node responses (`robots.txt`, dynamic `sitemap.xml`, `X-Robots-Tag`, SSR head HTML, IndexNow queue), or vanilla DOM.
3. **Generators (`@universal-seo/generators`)**: Build-time file emission for `robots.txt`, `sitemap.xml`, and `sitemap-index.xml`.
4. **Audit CLI (`@universal-seo/audit`)**: Bounded same-origin HTTP crawler evaluating status codes, meta coverage, canonical consistency, heading hierarchy, image alt attributes, JSON-LD validity, and thin-HTML JS rendering risks.

## Deployment Isolation Strategy

In this workspace, Vercel may build directly from `Humming_Tone/` and Render builds directly from `Server/`. Therefore, `Humming_Tone/src/seo/core.js` and `Server/seo/core.cjs` preserve standalone synced copies of `@universal-seo/core` verified by `universal-seo/tests/integration/end-to-end.test.js`.
