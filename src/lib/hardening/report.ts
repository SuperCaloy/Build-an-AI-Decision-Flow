export type FindingStatus = "fixed" | "known-limitation";

export type HardeningFinding = {
  id: string;
  area: string;
  status: FindingStatus;
  summary: string;
  action: string;
};

export type SeoChecklistItem = {
  id: string;
  label: string;
  status: "done" | "pending-deploy";
  detail: string;
};

export const HARDENING_FINDINGS: HardeningFinding[] = [
  {
    id: "F-1",
    area: "Garbage input",
    status: "fixed",
    summary:
      "WorkflowGraphSchema allowed unlimited nodes/edges and non-finite coordinates (Infinity, NaN).",
    action:
      "Capped nodes at 100, edges at 200, and required finite numeric coordinates in schema.ts.",
  },
  {
    id: "F-2",
    area: "Garbage input",
    status: "fixed",
    summary:
      "GET /api/runs/[runId] allowed arbitrarily long IDs to reach filesystem path handling.",
    action:
      "Added shared isValidRunId check enforcing /^[A-Za-z0-9_-]{1,128}$/ and returning 404.",
  },
  {
    id: "F-3",
    area: "Error handling",
    status: "fixed",
    summary:
      "Corrupt JSON inside .data/runs/<id>.json threw SyntaxError (HTTP 500) on single-run lookup.",
    action:
      "Updated FileRunStore.get() to return null on corrupt JSON or invalid shape so the API returns 404.",
  },
  {
    id: "F-4",
    area: "Double-submit",
    status: "fixed",
    summary:
      "Rapid double-clicks or double Ctrl+Enter before React re-rendered could fire two POST /api/workflows/run requests.",
    action:
      "Added a synchronous submittingRef guard in WorkflowApp.tsx around submitRun.",
  },
  {
    id: "F-5",
    area: "SEO / Meta",
    status: "fixed",
    summary:
      "Missing metadataBase, Open Graph tags, Twitter card tags, robots.txt, sitemap.xml, and social preview image.",
    action:
      "Added src/lib/seo/metadata.ts, src/app/robots.ts, src/app/sitemap.ts, and public/og-image.svg.",
  },
  {
    id: "F-6",
    area: "Review visibility",
    status: "fixed",
    summary:
      "No single page existed to present the honest break-test list and fixes for hardening review.",
    action: "Added this /hardening report page backed by typed report data.",
  },
  {
    id: "L-1",
    area: "Storage",
    status: "known-limitation",
    summary:
      "Local file-based run storage (.data/runs/) only fits a single local Node process.",
    action:
      "Swap FileRunStore for Postgres or Redis before deploying to serverless or multi-instance hosts.",
  },
  {
    id: "L-2",
    area: "Security",
    status: "known-limitation",
    summary:
      "No authentication, user isolation, or API rate limiting on /api/workflows/run or /api/runs.",
    action:
      "Add auth and per-IP/user rate limits before exposing the app publicly.",
  },
  {
    id: "L-3",
    area: "Realtime",
    status: "known-limitation",
    summary:
      "Live run updates poll GET /api/runs/[runId] every 500ms rather than streaming events.",
    action:
      "Replace polling with Inngest Realtime or SSE if higher concurrency is needed.",
  },
  {
    id: "L-4",
    area: "Idempotency",
    status: "known-limitation",
    summary:
      "No server-side Idempotency-Key header deduplicates duplicate submissions across tabs or retries.",
    action:
      "Accept an optional Idempotency-Key header backed by persistent storage in a future pass.",
  },
  {
    id: "L-5",
    area: "AI config",
    status: "known-limitation",
    summary:
      "Live decisions require OPENAI_API_KEY; otherwise AI_PROVIDER=mock must be used.",
    action:
      "Documented clearly; route returns HTTP 503 with setup instructions when the key is missing.",
  },
  {
    id: "L-6",
    area: "Findability",
    status: "known-limitation",
    summary:
      "Search-engine indexing and live PageSpeed/Lighthouse scores require a publicly deployed URL.",
    action:
      "Set NEXT_PUBLIC_SITE_URL at deploy time, then run PageSpeed Insights and verify search indexing.",
  },
  {
    id: "L-7",
    area: "Testing",
    status: "known-limitation",
    summary:
      "Cross-browser/device manual pass and Playwright E2E were deferred in favor of the Vitest suite.",
    action:
      "Run Playwright E2E and mobile Safari/Firefox checks before a public launch.",
  },
];

export const SEO_CHECKLIST: SeoChecklistItem[] = [
  {
    id: "S-1",
    label: "Page title and template",
    status: "done",
    detail: "Default title and per-page %s | Decision Flow template configured.",
  },
  {
    id: "S-2",
    label: "Meta description and keywords",
    status: "done",
    detail: "Concise description and relevant workflow/AI keywords added.",
  },
  {
    id: "S-3",
    label: "Social share preview (Open Graph + Twitter)",
    status: "done",
    detail: "Open Graph metadata, summary_large_image card, and public/og-image.svg.",
  },
  {
    id: "S-4",
    label: "Crawlability (robots.txt + sitemap.xml)",
    status: "done",
    detail: "App Router routes disallow /api/ and list / and /hardening.",
  },
  {
    id: "S-5",
    label: "Public search & live speed check",
    status: "pending-deploy",
    detail: "Requires a deployed public URL; run PageSpeed Insights after launch.",
  },
];
