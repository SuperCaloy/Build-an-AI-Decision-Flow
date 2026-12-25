import { resolveSiteUrl } from "@/lib/seo/metadata";

export const DEFAULT_VERIFY_URL = "https://internship-badge.netlify.app/";
export const DEFAULT_UMAMI_SCRIPT_URL = "https://cloud.umami.is/script.js";
export const DEFAULT_PLAUSIBLE_SCRIPT_URL = "https://plausible.io/js/script.js";

export type LaunchConfig = {
  siteUrl: string;
  isHttps: boolean;
  isCustomDomain: boolean;
  plausibleDomain: string | null;
  umamiWebsiteId: string | null;
  umamiScriptUrl: string;
  verifyUrl: string;
  badgeImageUrl: string | null;
};

export type AnalyticsScriptConfig = {
  id: string;
  src: string;
  dataAttributes: Record<string, string>;
};

export type LaunchChecklistItem = {
  id: "domain" | "analytics" | "hygiene" | "badge";
  title: string;
  detail: string;
  status: "ready" | "pending";
};

export function sanitizeHttpUrl(raw?: string): string | null {
  const candidate = (raw ?? "").trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveLaunchConfig(
  env: Record<string, string | undefined> = process.env,
): LaunchConfig {
  const siteUrl = resolveSiteUrl(env.NEXT_PUBLIC_SITE_URL);
  const parsedSite = new URL(siteUrl);
  const isHttps = parsedSite.protocol === "https:";
  const isCustomDomain =
    parsedSite.hostname !== "localhost" && parsedSite.hostname !== "127.0.0.1";

  const plausibleDomain = env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN?.trim() || null;
  const umamiWebsiteId = env.NEXT_PUBLIC_UMAMI_WEBSITE_ID?.trim() || null;
  const umamiScriptUrl =
    sanitizeHttpUrl(env.NEXT_PUBLIC_UMAMI_SCRIPT_URL) ??
    DEFAULT_UMAMI_SCRIPT_URL;
  const verifyUrl =
    sanitizeHttpUrl(env.NEXT_PUBLIC_FLYRANK_VERIFY_URL) ?? DEFAULT_VERIFY_URL;
  const badgeImageUrl = sanitizeHttpUrl(env.NEXT_PUBLIC_FLYRANK_BADGE_URL);

  return {
    siteUrl,
    isHttps,
    isCustomDomain,
    plausibleDomain,
    umamiWebsiteId,
    umamiScriptUrl,
    verifyUrl,
    badgeImageUrl,
  };
}

export function getAnalyticsScriptConfigs(
  config: LaunchConfig,
): AnalyticsScriptConfig[] {
  const scripts: AnalyticsScriptConfig[] = [];

  if (config.plausibleDomain) {
    scripts.push({
      id: "plausible-analytics",
      src: DEFAULT_PLAUSIBLE_SCRIPT_URL,
      dataAttributes: {
        "data-domain": config.plausibleDomain,
      },
    });
  }

  if (config.umamiWebsiteId) {
    scripts.push({
      id: "umami-analytics",
      src: config.umamiScriptUrl,
      dataAttributes: {
        "data-website-id": config.umamiWebsiteId,
      },
    });
  }

  return scripts;
}

export function buildLaunchChecklist(
  config: LaunchConfig,
): LaunchChecklistItem[] {
  const domainReady = config.isCustomDomain && config.isHttps;
  const analyticsProviders: string[] = [];
  if (config.plausibleDomain) analyticsProviders.push("Plausible");
  if (config.umamiWebsiteId) analyticsProviders.push("Umami");
  const analyticsReady = analyticsProviders.length > 0;

  return [
    {
      id: "domain",
      title: "Custom domain over HTTPS",
      detail: domainReady
        ? `Live address configured as ${config.siteUrl}.`
        : `Currently set to ${config.siteUrl}. Set NEXT_PUBLIC_SITE_URL to your HTTPS domain after deploy.`,
      status: domainReady ? "ready" : "pending",
    },
    {
      id: "analytics",
      title: "Free analytics",
      detail: analyticsReady
        ? `Configured: ${analyticsProviders.join(" + ")}. Verify live visits after deploy and save a screenshot.`
        : "No analytics provider configured yet. Set NEXT_PUBLIC_PLAUSIBLE_DOMAIN or NEXT_PUBLIC_UMAMI_WEBSITE_ID.",
      status: analyticsReady ? "ready" : "pending",
    },
    {
      id: "hygiene",
      title: "Launch hygiene",
      detail:
        "Favicon (/icon.svg), social-share preview (/og-image.svg), canonical URL, robots.txt, sitemap.xml, and page titles are wired.",
      status: "ready",
    },
    {
      id: "badge",
      title: "FlyRank graduate badge",
      detail: `Rendered in the footer and linked to ${config.verifyUrl}.`,
      status: "ready",
    },
  ];
}
