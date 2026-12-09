# Production Checklist & Operations Guide

## Pre-Release Verification

- [x] Phase 1 repository inspection completed (`docs/phase1-inspection.md`)
- [x] Production origin (`https://hummingtone.com`) validated against non-HTTPS / placeholder protections
- [x] Indexable storefront routes emit unique title, description, canonical, and JSON-LD
- [x] Private/transactional/admin routes (`/admin/*`, `/login`, `/usertab/cart`, `/usertab/checkout`, `/usertab/payment-success`, `/usertab/payment-failure`) emit `noindex, nofollow`
- [x] `/robots.txt` allows crawling of public pages & assets and disallows `/admin/`, `/login`, and checkout paths
- [x] `/sitemap.xml` emits only canonical, HTTP 200, indexable public URLs (never `noindex`, private, or alias `/usertab/product/:id` duplicates)
- [x] Product JSON-LD emits `aggregateRating` strictly when verified `reviewCount > 0`
- [x] Server exposes live DB-backed `/robots.txt`, `/sitemap.xml`, `X-Robots-Tag`, and optional `INDEXNOW_KEY` handler

## Post-Deploy Search Engine Setup (Manual Steps)

1. **Google Search Console**: Add `hummingtone.com` as a Domain property (DNS TXT verification) -> submit `https://hummingtone.com/sitemap.xml` -> inspect Homepage, Category, and Product URLs using URL Inspection.
2. **Bing Webmaster Tools & IndexNow**: Verify `hummingtone.com` -> submit `https://hummingtone.com/sitemap.xml` -> generate a key, set `INDEXNOW_KEY` in Render Server environment variables, and Server automatically serves `https://api.hummingtone.com/<key>.txt` (and notify Bing when products update).
3. **Structured Data & Core Web Vitals**: Validate live product & home URLs in Google Rich Results Test, Schema.org Validator, and PageSpeed Insights (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`).
