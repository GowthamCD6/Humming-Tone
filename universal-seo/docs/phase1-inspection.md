# Phase 1 — Repository Inspection & SEO Baseline

This document records the Phase 1 audit of the `Humming-Tone` workspace prior to implementing the Universal SEO toolkit and storefront integration.

## 1. Architecture Inventory

| Component | Path | Framework & Versions | Build / Start Commands | Rendering Model | Deployment Target |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Web Storefront & Admin** | `Humming_Tone/` | React `19.2.0`, Vite `7.2.4`, `react-router-dom` `7.11.0`, MUI `7.3.6`, Three.js `0.182.0` | `npm run build` (`vite build`), `npm run dev` | Client-rendered SPA (`index.html` + `src/main.jsx`) | **Vercel** (`https://hummingtone.com`) via `vercel.json` catch-all rewrite |
| **Backend API** | `Server/` | Node.js (Docker `node:20-alpine`), Express `5.2.1`, MySQL2 `3.16.0` (TiDB Cloud SSL), Cloudinary, Razorpay | `npm start` (`node app.js`) | JSON REST API + static `/uploads` | **Render** (`https://api.hummingtone.com`, `rootDir: Server`) |
| **Mobile App** | `HummingTone/` | React Native `0.87.1`, React `19.2.3`, React Navigation `7.x` | Android Gradle / Metro | Native Mobile App | Google Play Store / APK |
| **Universal SEO Toolkit** | `universal-seo/` | Framework-agnostic JS (ESM + JSDoc types, Node `>=20`) | `npm test` (`node --test`) | Pure core + React/Node/Vanilla adapters + generators + audit CLI | Reusable library + synced into `Humming_Tone/` and `Server/` |

### Gate 1 — How a URL Becomes an HTTP Response & Where Head Metadata Is Generated

1. **Production Web (`https://hummingtone.com`)**:
   - Requests for static files present in `Humming_Tone/public/` (copied to `Humming_Tone/dist/`) such as `/robots.txt`, `/sitemap.xml`, or assets are served directly by Vercel's edge CDN.
   - All other paths previously hit `Humming_Tone/vercel.json`'s catch-all rewrite (`/(.*) -> /index.html`), returning HTTP 200 with `Humming_Tone/dist/index.html`.
   - The browser downloads `/assets/*.js`, mounts React 19 in `Humming_Tone/src/main.jsx`, matches routes via `BrowserRouter` in `Humming_Tone/src/App.jsx`, and renders page components inside `<UserTab />` or `<AdminTab />`.
   - **Head metadata generation**: Initial fallback metadata lives in `Humming_Tone/index.html`. Dynamic per-route metadata (`<title>`, `<meta name="description">`, `<meta name="robots">`, `<link rel="canonical">`, OpenGraph, Twitter Cards, and `<script type="application/ld+json">`) is managed deterministically on route and data resolution via our React SEO adapter (`<SeoHead />`).

2. **Backend API (`https://api.hummingtone.com`)**:
   - Express 5 handles REST requests, CORS, security headers, rate limiting, TiDB Cloud MySQL queries, and serves dynamic `/robots.txt`, `/sitemap.xml`, `/sitemap-index.xml`, optional IndexNow key verification (`/:key.txt`), and `X-Robots-Tag: noindex, nofollow` on private/admin APIs.

---

## 2. Pre-Implementation SEO Baseline

- **`Humming_Tone/index.html`**: Contained only `<title>Humming Tone</title>` and a broken relative favicon path (`./src/assets/title-logo.png`, which breaks on nested paths such as `/usertab/details/1`). Missing meta description, canonical, robots policy, OpenGraph, Twitter Cards, and JSON-LD.
- **Per-Route Metadata**: 0 of 16+ public routes set dynamic `<title>`, `description`, `canonical`, OpenGraph, or structured data.
- **Private / Utility Routes**: `/login`, `/admin/*`, `/dashboard`, `/usertab/cart`, `/usertab/checkout`, `/usertab/payment-success`, and `/usertab/payment-failure` lacked `noindex, nofollow` protection.
- **Crawl & Discovery Files**: No `robots.txt` or `sitemap.xml` existed in `Humming_Tone/public/` or on `Server/`.
- **Duplicate Routes & Broken Links**:
  - Product detail view is mounted at both `/usertab/details/:id` and `/usertab/product/:id`; `ProductCard` linked to `/usertab/details/:id` while notifications linked to `/usertab/product/:id`, creating canonical ambiguity.
  - `Return&Exchange.jsx` linked to non-existent `/usertab/order_tracking` (actual route: `/usertab/track-order`).
  - `UserTab.jsx` notifications linked to non-existent `/usertab/my-orders` (actual route: `/usertab/track-order`).
- **Heading Hierarchy**: Collection pages (`Men's`, `Women's`, `Children's`, `Baby`, `Sports`) rendered `<h2>` without an `<h1>` landmark.
- **Structured Data**: Zero Schema.org JSON-LD (`Organization`, `WebSite`, `WebPage`, `Product`, `BreadcrumbList`, `LocalBusiness`).

---

## 3. Route Inventory

| Route Pattern | Access | Intended Indexability | Canonical Target | Data Update Source |
| :--- | :--- | :--- | :--- | :--- |
| `/` | Public redirect | Redirect target (`noindex` / redirect) | `https://hummingtone.com/usertab/home` | Static route |
| `/usertab/home` | Public | Index (`index, follow`) | `https://hummingtone.com/usertab/home` | `fetch_featured_products`, `fetch_new_arrivals`, `site_content` |
| `/usertab/all-products` | Public | Index (`index, follow`) | `https://hummingtone.com/usertab/all-products` | `products` table |
| `/usertab/featured-products` | Public | Index (`index, follow`) | `https://hummingtone.com/usertab/featured-products` | `products` (`is_featured = 1`) |
| `/usertab/men`, `/women`, `/children`, `/baby`, `/sports` | Public (respecting `genderStatus`) | Index when gender active; `noindex` if disabled by admin | `https://hummingtone.com/usertab/<gender>` (or category param when filtered, canonicalized appropriately) | `products`, `genders`, `categories` |
| `/usertab/customize` | Public | Index (`index, follow`) | `https://hummingtone.com/usertab/customize` | `customize_*` tables |
| `/usertab/details/:id` | Public | Index (`index, follow`) when active product found | `https://hummingtone.com/usertab/details/:id` | `products`, `product_variants`, `product_reviews` |
| `/usertab/product/:id` | Public alias | Non-canonical alias (`noindex` / canonical -> `/usertab/details/:id`) | `https://hummingtone.com/usertab/details/:id` | `products` |
| `/usertab/about-us`, `/contact_us`, `/shipping_info`, `/return_&_exchange`, `/privacy_policy`, `/terms_of_service` | Public | Index (`index, follow`) | Self-canonical | Static editorial + `site_settings` |
| `/usertab/track-order` | Public tool / user state | `noindex, follow` | Self | Customer order lookup |
| `/usertab/cart`, `/checkout`, `/payment-success`, `/payment-failure` | Transactional | `noindex, nofollow` | Self / excluded from sitemap | Client cart + Razorpay |
| `/login`, `/dashboard`, `/admin/*` | Authenticated Admin | `noindex, nofollow` + `Disallow: /admin/` | Excluded from sitemap | JWT Admin auth |
| `/customize` | Legacy redirect | Redirect -> `/usertab/customize` | `/usertab/customize` | Static |

---

## 4. Risk Register

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Isolated Root Deployments (`Server` on Render, `Humming_Tone` on Vercel)** | Imports referencing `../universal-seo` fail when CI/Docker copies only `Server/` or `Humming_Tone/` | Keep `universal-seo` as canonical source with tests & sync script, and maintain standalone synced copies inside `Humming_Tone/src/seo/` and `Server/seo/`. |
| **Node 20 CJS on Render vs ESM in Vite** | `ERR_REQUIRE_ESM` on `Server/` if importing ESM directly | Keep `Server/seo/` CJS-compatible (`module.exports`) and test parity against `universal-seo/packages/core`. |
| **Client-side SPA Rendering & Soft 404s** | Crawlers seeing empty defaults or product missing IDs indexed as thin 200 pages | Provide meaningful fallback content in `index.html`, update DOM synchronously on navigation, emit `noindex` when product fails to load, and document SSR/prerender upgrade path. |
| **Placeholder Brand/Review Leakage** | Fake review ratings or `example.test` canonicals in production | `validateConfig` rejects `example.test` in production; `productSchema` omits `aggregateRating` unless verified `reviewCount > 0`. |
| **Vercel Catch-All Rewrite Intercepting `/robots.txt` or `/sitemap.xml`** | Crawlers receiving HTML instead of XML/plain text | Exclude `robots.txt`, `sitemap*.xml`, and `*.txt` verification keys from catch-all rewrite in `vercel.json` and emit static files in `public/` during build. |

---

## 5. Implementation Decision

1. Build `universal-seo/` at the repository root following the multi-package blueprint (`core`, `adapters/react`, `adapters/node`, `adapters/vanilla`, `generators`, `audit`, `tests`, `docs`, `.github/workflows`, governance files).
2. Integrate `SeoHead` + `seoConfig` across every user, support, product, transactional, and admin route in `Humming_Tone/`.
3. Add build-time `robots.txt` + `sitemap.xml` generation (`Humming_Tone/scripts/generate-seo.mjs`) + Vercel rewrite exclusions and security headers.
4. Add dynamic DB-backed `/robots.txt`, `/sitemap.xml`, `/sitemap-index.xml`, `X-Robots-Tag`, and IndexNow notification queue in `Server/`.
5. Validate everything with automated unit/integration tests, technical SEO audit CLI checks, ESLint, and Vite production build.
