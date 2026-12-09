# Universal SEO Toolkit

A reusable, framework-agnostic SEO toolkit and Humming Tone production integration implementing configuration validation, URL policy, metadata resolution, canonical conflict detection, Schema.org JSON-LD builders, sitemap/robots generation, IndexNow integration, and a bounded technical SEO audit CLI.

## Repository Layout

- `universal-seo/packages/core` — Zero-dependency pure SEO modules (`config`, `urls`, `metadata`, `robots`, `canonical`, `schema`, `sitemap`, `audit`).
- `universal-seo/packages/adapters/react` — React hook (`useSeo`) and declarative `<SeoHead />` component.
- `universal-seo/packages/adapters/node` — Express/Node HTTP handlers (`robots.txt`, `sitemap.xml`, `X-Robots-Tag`, SSR head HTML renderer, IndexNow client).
- `universal-seo/packages/adapters/vanilla` — Framework-free DOM head manager (`applyDomSeo`).
- `universal-seo/packages/generators` — Build-time `robots.txt` and `sitemap.xml` / `sitemap-index.xml` generators.
- `universal-seo/packages/audit` — Bounded same-origin crawler & technical audit CLI (`universal-seo-audit`).
- `universal-seo/docs` — Architecture, configuration, framework recipes, troubleshooting, and production checklist.
- `universal-seo/tests` — Automated unit and integration tests (`npm test`).

## Quick Start

```bash
cd universal-seo
npm test
node packages/audit/src/cli.js --origin https://hummingtone.com --max-pages 50 --format md
```

## Important Boundary

Technical SEO tooling improves crawlability, canonical clarity, metadata hygiene, and structured-data eligibility. It cannot guarantee crawling, indexing, rich-result display, traffic, or rankings.
