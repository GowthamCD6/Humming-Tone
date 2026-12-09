import { useEffect, useMemo } from "react";
import { resolvePageSEO } from "../../../core/src/index.js";
import { applyDomSeo } from "../../vanilla/src/index.js";

/**
 * React hook for managing page SEO metadata using the framework-agnostic core.
 */
export function useSeo(config, page, options = {}) {
  const pageKey = JSON.stringify(page || {});
  const env = options.environment || "production";

  const resolved = useMemo(() => {
    const parsedPage = JSON.parse(pageKey);
    return resolvePageSEO(config, parsedPage, { environment: env });
  }, [config, pageKey, env]);

  useEffect(() => {
    applyDomSeo(resolved);
  }, [resolved]);

  return resolved;
}

/**
 * Declarative React component that keeps document <head> synchronized with route SEO state.
 */
export function SeoHead({ config, page, environment }) {
  useSeo(config, page, { environment });
  return null;
}

export default SeoHead;
