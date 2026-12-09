export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type CheckType = "deterministic" | "heuristic" | "manual-review-required";

export interface RobotsPolicy {
  index: boolean;
  follow: boolean;
  noarchive?: boolean;
  nosnippet?: boolean;
  noimageindex?: boolean;
  maxSnippet?: number;
  maxImagePreview?: "none" | "standard" | "large";
}

export interface AlternateLink {
  hreflang: string;
  href: string;
}

export interface PageSEO {
  title: string;
  description?: string;
  canonical?: string;
  robots?: RobotsPolicy;
  locale?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: "website" | "article" | "product";
  twitterCard?: "summary" | "summary_large_image";
  alternates?: AlternateLink[];
  jsonLd?: Record<string, unknown>[];
}

export interface RouteRecord {
  path: string;
  seo: PageSEO;
  url?: string;
  lastModified?: string;
  status?: number;
  isPublic?: boolean;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}

export interface EnvironmentPolicy {
  indexable: boolean;
}

export interface SEOConfig {
  siteUrl: string;
  preferredHost?: string;
  defaultLocale?: string;
  defaultTitle: string;
  titleTemplate?: string;
  defaultDescription: string;
  defaultSocialImage?: string;
  trailingSlash?: boolean;
  canonicalQueryAllowlist?: string[];
  sitemap?: {
    enabled?: boolean;
    path?: string;
    includeLastModified?: boolean;
    maxUrlsPerFile?: number;
  };
  robots?: {
    allow?: string[];
    disallow?: string[];
    sitemapPath?: string;
  };
  environments?: Record<string, EnvironmentPolicy>;
}

export interface AuditIssue {
  ruleId: string;
  severity: Severity;
  checkType: CheckType;
  url: string;
  message: string;
  recommendation: string;
  status: "fail" | "warn" | "pass";
  evidence?: string;
}

export function validateConfig(config: SEOConfig, options?: { environment?: string }): {
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalized: SEOConfig | null;
};

export function normalizeUrl(
  input: string,
  policy: {
    siteUrl: string;
    preferredHost?: string;
    trailingSlash?: boolean;
    allowedQueryParams?: string[];
    stripHash?: boolean;
  }
): string;

export function formatRobots(policy?: Partial<RobotsPolicy>): string;
export function buildRobotsTxt(config: SEOConfig, options?: { environment?: string }): string;
export function resolveCanonical(
  pageUrl: string,
  route: { canonical?: string; redirectTarget?: string; sitemapUrl?: string },
  config: SEOConfig
): { canonical: string; issues: AuditIssue[] };

export function applyTitleTemplate(title: string, template?: string): string;
export function resolvePageSEO(
  config: SEOConfig,
  page: Partial<PageSEO> & { url?: string; path?: string },
  options?: { environment?: string }
): Record<string, unknown>;

export function serializeJsonLd(payload: Record<string, unknown> | Record<string, unknown>[]): string;
export function organizationSchema(data: Record<string, unknown>): Record<string, unknown>;
export function websiteSchema(data: Record<string, unknown>): Record<string, unknown>;
export function webPageSchema(data: Record<string, unknown>): Record<string, unknown>;
export function articleSchema(data: Record<string, unknown>): Record<string, unknown>;
export function productSchema(data: Record<string, unknown>): Record<string, unknown>;
export function breadcrumbSchema(items: Array<{ name: string; url?: string }>): Record<string, unknown>;
export function localBusinessSchema(data: Record<string, unknown>): Record<string, unknown>;

export function buildSitemap(routes: RouteRecord[], config: SEOConfig): {
  files: Array<{ filename: string; xml: string; urlCount: number }>;
  indexXml: string | null;
  warnings: string[];
  excluded: Array<{ path: string; reason: string }>;
};

export function auditPage(snapshot: Record<string, unknown>, context?: Record<string, unknown>): AuditIssue[];
export function summarizeAudit(reports: Array<{ url: string; issues: AuditIssue[] }>): Record<string, unknown>;
