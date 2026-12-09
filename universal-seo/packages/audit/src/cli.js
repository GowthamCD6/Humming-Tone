#!/usr/bin/env node
import { crawlAndAudit, formatAuditReport } from "./index.js";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    args[key] = val;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.origin) {
    console.error("Usage: universal-seo-audit --origin <https://example.com> [--max-pages 50] [--max-depth 3] [--format json|md|html]");
    process.exit(1);
  }

  const result = await crawlAndAudit({
    origin: args.origin,
    maxPages: Number(args["max-pages"] || 50),
    maxDepth: Number(args["max-depth"] || 3),
    sitemapPath: args.sitemap === "false" ? null : args.sitemap || "/sitemap.xml",
    respectRobots: args["ignore-robots"] !== "true",
  });

  console.log(formatAuditReport(result, args.format || "json"));
  if (result.summary.bySeverity.critical > 0) {
    process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error("Audit failed:", err);
  process.exit(1);
});
