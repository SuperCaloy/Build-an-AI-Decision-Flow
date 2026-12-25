import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import {
  DEFAULT_UMAMI_SCRIPT_URL,
  DEFAULT_VERIFY_URL,
  buildLaunchChecklist,
  getAnalyticsScriptConfigs,
  resolveLaunchConfig,
  sanitizeHttpUrl,
} from "@/lib/launch/config";
import { buildSiteMetadata } from "@/lib/seo/metadata";

describe("sanitizeHttpUrl", () => {
  it("accepts valid http and https URLs and trims whitespace", () => {
    expect(sanitizeHttpUrl("  https://example.com/verify/123  ")).toBe(
      "https://example.com/verify/123",
    );
    expect(sanitizeHttpUrl("http://localhost:3000")).toBe(
      "http://localhost:3000/",
    );
  });

  it("rejects empty, malformed, and unsafe schemes", () => {
    expect(sanitizeHttpUrl("")).toBeNull();
    expect(sanitizeHttpUrl(undefined)).toBeNull();
    expect(sanitizeHttpUrl("not-a-url")).toBeNull();
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("data:text/html,hi")).toBeNull();
  });
});

describe("resolveLaunchConfig", () => {
  it("defaults cleanly when env vars are unset", () => {
    const config = resolveLaunchConfig({});
    expect(config.siteUrl).toBe("http://localhost:3000");
    expect(config.isHttps).toBe(false);
    expect(config.isCustomDomain).toBe(false);
    expect(config.plausibleDomain).toBeNull();
    expect(config.umamiWebsiteId).toBeNull();
    expect(config.umamiScriptUrl).toBe(DEFAULT_UMAMI_SCRIPT_URL);
    expect(config.verifyUrl).toBe(DEFAULT_VERIFY_URL);
    expect(config.badgeImageUrl).toBeNull();
  });

  it("parses custom HTTPS domain, analytics, and badge verification URLs", () => {
    const config = resolveLaunchConfig({
      NEXT_PUBLIC_SITE_URL: "https://decisionflow.dev/app",
      NEXT_PUBLIC_PLAUSIBLE_DOMAIN: "decisionflow.dev",
      NEXT_PUBLIC_UMAMI_WEBSITE_ID: "site-abc-123",
      NEXT_PUBLIC_UMAMI_SCRIPT_URL: "https://analytics.decisionflow.dev/script.js",
      NEXT_PUBLIC_FLYRANK_VERIFY_URL: "https://verify.flyrank.ai/grad/me",
      NEXT_PUBLIC_FLYRANK_BADGE_URL: "https://internship-badge.netlify.app/badge.svg",
    });

    expect(config.siteUrl).toBe("https://decisionflow.dev");
    expect(config.isHttps).toBe(true);
    expect(config.isCustomDomain).toBe(true);
    expect(config.plausibleDomain).toBe("decisionflow.dev");
    expect(config.umamiWebsiteId).toBe("site-abc-123");
    expect(config.umamiScriptUrl).toBe(
      "https://analytics.decisionflow.dev/script.js",
    );
    expect(config.verifyUrl).toBe("https://verify.flyrank.ai/grad/me");
    expect(config.badgeImageUrl).toBe(
      "https://internship-badge.netlify.app/badge.svg",
    );
  });

  it("falls back safely when verification or badge URLs use unsafe schemes", () => {
    const config = resolveLaunchConfig({
      NEXT_PUBLIC_FLYRANK_VERIFY_URL: "javascript:alert(1)",
      NEXT_PUBLIC_FLYRANK_BADGE_URL: "data:image/svg+xml,<svg/>",
      NEXT_PUBLIC_UMAMI_SCRIPT_URL: "javascript:void(0)",
    });

    expect(config.verifyUrl).toBe(DEFAULT_VERIFY_URL);
    expect(config.badgeImageUrl).toBeNull();
    expect(config.umamiScriptUrl).toBe(DEFAULT_UMAMI_SCRIPT_URL);
  });
});

describe("getAnalyticsScriptConfigs", () => {
  it("returns no scripts when analytics env vars are unset", () => {
    const config = resolveLaunchConfig({});
    expect(getAnalyticsScriptConfigs(config)).toEqual([]);
  });

  it("returns Plausible and Umami script descriptors when configured", () => {
    const plausibleOnly = getAnalyticsScriptConfigs(
      resolveLaunchConfig({
        NEXT_PUBLIC_PLAUSIBLE_DOMAIN: "decisionflow.dev",
      }),
    );
    expect(plausibleOnly).toHaveLength(1);
    expect(plausibleOnly[0]).toMatchObject({
      id: "plausible-analytics",
      src: "https://plausible.io/js/script.js",
      dataAttributes: { "data-domain": "decisionflow.dev" },
    });

    const both = getAnalyticsScriptConfigs(
      resolveLaunchConfig({
        NEXT_PUBLIC_PLAUSIBLE_DOMAIN: "decisionflow.dev",
        NEXT_PUBLIC_UMAMI_WEBSITE_ID: "umami-123",
      }),
    );
    expect(both).toHaveLength(2);
    expect(both[1]).toMatchObject({
      id: "umami-analytics",
      src: DEFAULT_UMAMI_SCRIPT_URL,
      dataAttributes: { "data-website-id": "umami-123" },
    });
  });
});

describe("SEO launch hygiene and sitemap", () => {
  it("includes canonical URL and favicon icons in metadata", () => {
    const meta = buildSiteMetadata("https://decisionflow.dev");
    expect(meta.alternates?.canonical).toBe("https://decisionflow.dev");
    expect(meta.icons).toMatchObject({
      shortcut: "/icon.svg",
      apple: "/icon.svg",
    });
  });

  it("includes /launch in sitemap entries", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/hardening"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/launch"))).toBe(true);
  });
});

describe("buildLaunchChecklist", () => {
  it("marks domain/HTTPS and analytics as pending locally and ready when configured", () => {
    const localItems = buildLaunchChecklist(resolveLaunchConfig({}));
    expect(localItems.find((item) => item.id === "domain")?.status).toBe(
      "pending",
    );
    expect(localItems.find((item) => item.id === "analytics")?.status).toBe(
      "pending",
    );
    expect(localItems.find((item) => item.id === "hygiene")?.status).toBe(
      "ready",
    );
    expect(localItems.find((item) => item.id === "badge")?.status).toBe(
      "ready",
    );

    const liveItems = buildLaunchChecklist(
      resolveLaunchConfig({
        NEXT_PUBLIC_SITE_URL: "https://decisionflow.dev",
        NEXT_PUBLIC_PLAUSIBLE_DOMAIN: "decisionflow.dev",
      }),
    );
    expect(liveItems.find((item) => item.id === "domain")?.status).toBe(
      "ready",
    );
    expect(liveItems.find((item) => item.id === "analytics")?.status).toBe(
      "ready",
    );
  });
});
