# Security Policy

- Never pass untrusted raw strings directly into HTML or `<script type="application/ld+json">` without `serializeJsonLd` escaping.
- Never allow credential-bearing URLs (`https://user:pass@...`) into canonical tags, OpenGraph URLs, or sitemaps.
- Keep `INDEXNOW_KEY`, database credentials, and admin tokens out of client-side bundles.
- Report security issues privately to the repository maintainers.
