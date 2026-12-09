import fs from "node:fs/promises";
import path from "node:path";
import { validateConfig, buildRobotsTxt, buildSitemap } from "../../core/src/index.js";

/**
 * Generates validated robots.txt and sitemap XML files on disk.
 * Fails loudly on critical configuration errors.
 */
export async function generateSeoFiles({
  config,
  routes = [],
  outDir,
  environment = "production",
}) {
  if (!outDir) {
    throw new Error("outDir is required to write generated SEO files.");
  }

  const validation = validateConfig(config, { environment });
  if (!validation.valid) {
    throw new Error(`SEO configuration invalid:\n- ${validation.errors.join("\n- ")}`);
  }

  const normalizedConfig = validation.normalized;
  await fs.mkdir(outDir, { recursive: true });

  const written = [];
  const robotsTxt = buildRobotsTxt(normalizedConfig, { environment });
  const robotsFile = path.join(outDir, "robots.txt");
  await fs.writeFile(robotsFile, robotsTxt, "utf8");
  written.push(robotsFile);

  let sitemapResult = { files: [], indexXml: null, warnings: [], excluded: [] };
  const isIndexableEnv =
    normalizedConfig.environments?.[environment]?.indexable ?? environment === "production";

  if (normalizedConfig.sitemap?.enabled !== false && isIndexableEnv) {
    sitemapResult = buildSitemap(routes, normalizedConfig);
    for (const file of sitemapResult.files) {
      const target = path.join(outDir, file.filename);
      await fs.writeFile(target, file.xml, "utf8");
      written.push(target);
    }
    if (sitemapResult.indexXml) {
      const indexTarget = path.join(outDir, "sitemap-index.xml");
      await fs.writeFile(indexTarget, sitemapResult.indexXml, "utf8");
      written.push(indexTarget);
    }
  }

  return {
    written,
    warnings: [...validation.warnings, ...sitemapResult.warnings],
    excluded: sitemapResult.excluded,
  };
}
