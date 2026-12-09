# Configuration Reference

```js
export const seoConfig = {
  siteUrl: "https://hummingtone.com",
  preferredHost: "hummingtone.com",
  defaultLocale: "en",
  defaultTitle: "Humming Tone | Contemporary Apparel & Bespoke Atelier",
  titleTemplate: "%s | Humming Tone",
  defaultDescription: "Curated contemporary apparel and bespoke custom clothing.",
  defaultSocialImage: "/social/default.png",
  trailingSlash: false,
  canonicalQueryAllowlist: [],
  sitemap: {
    enabled: true,
    path: "/sitemap.xml",
    includeLastModified: true,
    maxUrlsPerFile: 45000,
  },
  robots: {
    allow: ["/"],
    disallow: ["/admin/", "/login", "/dashboard", "/usertab/cart", "/usertab/checkout"],
    sitemapPath: "/sitemap.xml",
  },
  environments: {
    production: { indexable: true },
    preview: { indexable: false },
    staging: { indexable: false },
    development: { indexable: false },
  },
};
```

## Validation Rules

- Production builds require an absolute `https://` `siteUrl` with no credentials (`user:pass@`) and reject `.test`, `.example`, `.invalid`, and `localhost` hosts.
- Preview/staging/development environments automatically resolve to `noindex,nofollow,noarchive` and omit production sitemap references in `robots.txt`.
