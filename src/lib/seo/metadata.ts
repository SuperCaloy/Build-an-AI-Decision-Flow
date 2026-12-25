import type { Metadata } from "next";

const DEFAULT_SITE_URL = "http://localhost:3000";

export function resolveSiteUrl(raw?: string): string {
  const candidate = (raw ?? process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (!candidate) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_SITE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function buildSiteMetadata(rawSiteUrl?: string): Metadata {
  const siteUrl = resolveSiteUrl(rawSiteUrl);
  const title = "Decision Flow | Visual AI decision workflows";
  const description =
    "Draw a flow of AI YES/NO decisions. Each node becomes one durable Inngest step with live execution logs and retries.";

  return {
    metadataBase: new URL(siteUrl),
    alternates: {
      canonical: siteUrl,
    },
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/favicon.ico" },
      ],
      shortcut: "/icon.svg",
      apple: "/icon.svg",
    },
    title: {
      default: title,
      template: "%s | Decision Flow",
    },
    description,
    keywords: [
      "AI workflow",
      "decision flow",
      "Inngest",
      "React Flow",
      "Next.js",
      "YES/NO branching",
    ],
    openGraph: {
      type: "website",
      siteName: "Decision Flow",
      title,
      description,
      url: siteUrl,
      images: [
        {
          url: "/og-image.svg",
          width: 1200,
          height: 630,
          alt: "Decision Flow: visual AI YES/NO workflow editor",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.svg"],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}
