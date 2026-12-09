# SEO Troubleshooting Guide

| Symptom | Likely Checks |
| :--- | :--- |
| URL discovered but not indexed | Inspect `robots` meta / `X-Robots-Tag`, canonical target alignment, thin/duplicate content, HTTP status, internal links, and Search Console URL Inspection details. |
| Page indexed under wrong URL | Ensure HTTP redirects, `<link rel="canonical">`, internal `<Link to="...">` paths (e.g. `/usertab/details/:id` vs `/usertab/product/:id`), sitemap `<loc>` entries, and `preferredHost` all agree. |
| Google sees blank or incomplete page | Check console JavaScript errors, blocked Cloudinary/API assets, slow client data fetching, or upgrade key landing pages from client-only SPA to build-time prerendering or SSR. |
| Sitemap submitted but URLs absent | Verify valid XML syntax, HTTP 200 without redirects, `<urlset>` origin match (`https://hummingtone.com`), and absence of `noindex` tags on listed URLs. |
| Rich result not displayed | Validate with Google Rich Results Test and Schema.org Validator; confirm price, stock, and visible review counts match schema output; display is never guaranteed by eligibility alone. |
| INP or LCP poor | Code-split non-storefront bundles (Admin/3D Customizer), preconnect critical CDNs (`res.cloudinary.com`, `api.hummingtone.com`), reserve image dimensions (`width`/`height`), and lazy-load below-fold cards. |
