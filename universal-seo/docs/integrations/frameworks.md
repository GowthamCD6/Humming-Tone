# Framework Integration Recipes

The core SEO data model stays identical across frameworks; only the delivery adapter changes.

## React (Vite / SPA)
- Use `<SeoHead page={...} />` or `useSeo(page)` inside `Humming_Tone/src/seo/SeoHead.jsx` backed by `@universal-seo/core`.
- Use real React Router `<Link to="...">` anchor links (`href`) rather than click-only divs.
- Code-split non-storefront/admin/heavy 3D routes so public landing bundles remain small for LCP & INP.

## Node.js / Express
- Mount `routes/seo/sitemap.js` to serve dynamic DB-backed `/robots.txt`, `/sitemap.xml`, `/sitemap-index.xml`, and IndexNow verification keys (`/:key.txt`).
- Apply `X-Robots-Tag: noindex, nofollow` middleware on `/admin`, `/api`, and transactional checkout/cart endpoints.
- Notify IndexNow asynchronously on product create/update/delete when `INDEXNOW_KEY` is configured on the server.

## Next.js / Vue / Angular / Svelte / Vanilla HTML
- Use `@universal-seo/core` (`resolvePageSEO`, `buildSitemap`, `buildRobotsTxt`, schema builders) directly inside framework metadata hooks (`generateMetadata` in Next.js App Router, `useHead` in Vue, `Title`/`Meta` in Angular, `<svelte:head>` in SvelteKit, or `applyDomSeo` / `renderHeadTagsHtml` in static/Node HTML).
