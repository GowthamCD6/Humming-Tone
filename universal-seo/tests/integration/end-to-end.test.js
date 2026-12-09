import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { generateSeoFiles } from "../../packages/generators/src/index.js";
import { crawlAndAudit } from "../../packages/audit/src/index.js";
import { createIndexNowClient } from "../../packages/adapters/node/src/index.js";
import * as frontendCore from "../../../Humming_Tone/src/seo/core.js";

const require = createRequire(import.meta.url);
const serverCore = require("../../../Server/seo/core.cjs");

test("generateSeoFiles writes valid robots.txt and sitemap.xml and fails on invalid prod config", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "useo-gen-"));
  try {
    await assert.rejects(() =>
      generateSeoFiles({
        config: { siteUrl: "https://www.example.test", defaultTitle: "X", defaultDescription: "Y" },
        routes: [],
        outDir: tmpDir,
        environment: "production",
      })
    );

    const out = await generateSeoFiles({
      config: {
        siteUrl: "https://hummingtone.com",
        defaultTitle: "Humming Tone",
        defaultDescription: "Contemporary Apparel",
        robots: { allow: ["/"], disallow: ["/admin/"], sitemapPath: "/sitemap.xml" },
      },
      routes: [
        { path: "/usertab/home", seo: { title: "Home", robots: { index: true } } },
        { path: "/admin/dashboard", isPublic: false, seo: { title: "Admin", robots: { index: false } } },
      ],
      outDir: tmpDir,
      environment: "production",
    });

    assert.equal(out.written.length, 2);
    const robots = await fs.readFile(path.join(tmpDir, "robots.txt"), "utf8");
    const sitemap = await fs.readFile(path.join(tmpDir, "sitemap.xml"), "utf8");
    assert.match(robots, /Sitemap: https:\/\/hummingtone\.com\/sitemap\.xml/);
    assert.match(sitemap, /https:\/\/hummingtone\.com\/usertab\/home/);
    assert.doesNotMatch(sitemap, /admin\/dashboard/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("crawlAndAudit detects clean pages and catches SEO regressions over live HTTP", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/robots.txt") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      return res.end("User-agent: *\nDisallow: /private\nAllow: /\nSitemap: http://127.0.0.1/sitemap.xml\n");
    }
    if (req.url === "/sitemap.xml") {
      res.writeHead(200, { "Content-Type": "application/xml" });
      return res.end('<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>http://127.0.0.1:' + server.address().port + '/</loc></url></urlset>');
    }
    if (req.url === "/good") {
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(`<!doctype html><html lang="en"><head>
        <title>Good Page | Test</title>
        <meta name="description" content="Helpful description." />
        <meta name="robots" content="index,follow" />
        <link rel="canonical" href="http://127.0.0.1:${server.address().port}/good" />
        <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"Good"}</script>
      </head><body><h1>Good Page</h1><p>Substantial editorial copy for search crawlers to index properly.</p><img src="/a.jpg" alt="Product" /></body></html>`);
    }
    if (req.url === "/broken") {
      res.writeHead(404, { "Content-Type": "text/html" });
      return res.end("<html><body>Not found</body></html>");
    }
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(`<!doctype html><html lang="en"><head>
      <title>Home | Test</title>
      <meta name="description" content="Home description." />
      <link rel="canonical" href="http://127.0.0.1:${server.address().port}/" />
    </head><body><h1>Welcome</h1><p>Links to pages with real content for verification.</p><a href="/good">Good</a><a href="/broken">Broken</a></body></html>`);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const result = await crawlAndAudit({ origin, maxPages: 10, maxDepth: 2 });
    assert.ok(result.reports.length >= 3);
    const brokenReport = result.reports.find((r) => r.url.endsWith("/broken"));
    assert.ok(brokenReport);
    assert.ok(brokenReport.issues.some((i) => i.ruleId === "HTTP_STATUS_ERROR"));

    const goodReport = result.reports.find((r) => r.url.endsWith("/good"));
    assert.equal(goodReport.issues.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Frontend and Server synced SEO cores maintain behavioral parity", () => {
  const normalizedFront = frontendCore.normalizeUrl("/usertab/details/5/?utm_source=x", {
    siteUrl: "https://hummingtone.com",
  });
  const normalizedServer = serverCore.normalizeUrl("/usertab/details/5/?utm_source=x", {
    siteUrl: "https://hummingtone.com",
  });
  assert.equal(normalizedFront, "https://hummingtone.com/usertab/details/5");
  assert.equal(normalizedFront, normalizedServer);

  const prod = frontendCore.productSchema({
    name: "Linen Shirt",
    url: normalizedFront,
    price: 1899,
    reviewCount: 0,
    ratingValue: 0,
  });
  assert.equal(prod.aggregateRating, undefined);
});

test("IndexNow client deduplicates and filters off-host URLs", async () => {
  const calls = [];
  const client = createIndexNowClient({
    host: "hummingtone.com",
    key: "testkey123",
    fetchImpl: async (url, init) => {
      calls.push(JSON.parse(init.body));
      return { ok: true, status: 202 };
    },
  });

  const first = await client.submitUrls([
    "https://hummingtone.com/usertab/details/1",
    "https://other.example/evil",
  ]);
  assert.equal(first.ok, true);
  assert.equal(calls[0].urlList.length, 1);

  const dup = await client.submitUrls(["https://hummingtone.com/usertab/details/1"]);
  assert.equal(dup.skipped, true);
});
