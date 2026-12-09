# Contributing to Universal SEO

1. Keep `@universal-seo/core` free of browser globals (`window`, `document`), framework imports, and runtime `process.env` reads.
2. Add unit/integration tests under `universal-seo/tests/` for every new rule, schema builder, or normalization edge case.
3. Never commit secrets, real user credentials, or fabricated schema ratings/testimonials.
4. Run `npm test` inside `universal-seo/` and `npm run lint && npm run build` inside `Humming_Tone/` before submitting changes.
