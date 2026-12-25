import type { Metadata } from "next";
import Link from "next/link";
import { FlyRankBadge } from "@/components/launch/FlyRankBadge";
import { SiteFooter } from "@/components/launch/SiteFooter";
import {
  buildLaunchChecklist,
  resolveLaunchConfig,
} from "@/lib/launch/config";

export const metadata: Metadata = {
  title: "Launch Checklist",
  description:
    "Custom domain, HTTPS, free analytics, launch hygiene, and FlyRank graduate badge status for Decision Flow.",
};

export default function LaunchPage() {
  const config = resolveLaunchConfig();
  const checklist = buildLaunchChecklist(config);
  const readyCount = checklist.filter((item) => item.status === "ready").length;

  return (
    <main className="mx-auto max-w-4xl px-6 py-12 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate-500">
            Plant Your Flag
          </p>
          <h1 className="mt-1 font-display text-4xl leading-tight">
            Domain &amp; Badge Launch Checklist
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Current live status for custom domain, HTTPS, free analytics,
            metadata hygiene, and the FlyRank graduate badge.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          Back to editor
        </Link>
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-white p-4">
          <p className="font-mono text-xs uppercase text-slate-500">
            Checklist ready
          </p>
          <p className="mt-1 text-3xl font-semibold text-yes">
            {readyCount}/{checklist.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4">
          <p className="font-mono text-xs uppercase text-slate-500">HTTPS</p>
          <p className="mt-1 text-xl font-semibold text-ink">
            {config.isHttps ? "Enabled" : "Local / HTTP"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4">
          <p className="font-mono text-xs uppercase text-slate-500">
            Badge preview
          </p>
          <div className="mt-2">
            <FlyRankBadge
              verifyUrl={config.verifyUrl}
              badgeImageUrl={config.badgeImageUrl}
            />
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Automated status</h2>
        <ul className="mt-3 space-y-2">
          {checklist.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-white px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-ink">{item.title}</p>
                <p className="text-slate-600">{item.detail}</p>
              </div>
              <span
                className={
                  item.status === "ready"
                    ? "rounded-full bg-yes/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-yes"
                    : "rounded-full bg-run/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#7a5200]"
                }
              >
                {item.status === "ready" ? "Ready" : "After deploy"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 rounded-xl border border-border bg-white p-5">
        <h2 className="text-lg font-semibold">Final manual launch steps</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>
            Add a DNS <code className="font-mono text-xs">CNAME</code> record for{" "}
            <code className="font-mono text-xs">decisionflow</code> pointing to
            your host so{" "}
            <code className="font-mono text-xs">
              https://decisionflow.ramonpacilona.site
            </code>{" "}
            serves over HTTPS (leaving{" "}
            <code className="font-mono text-xs">ramonpacilona.site</code>{" "}
            untouched).
          </li>
          <li>
            Set{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_SITE_URL=https://decisionflow.ramonpacilona.site
            </code>{" "}
            in your host environment settings.
          </li>
          <li>
            Set{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_PLAUSIBLE_DOMAIN=decisionflow.ramonpacilona.site
            </code>{" "}
            or{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_UMAMI_WEBSITE_ID
            </code>{" "}
            and save a screenshot showing live analytics visits.
          </li>
          <li>
            Set{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_FLYRANK_VERIFY_URL
            </code>{" "}
            (and optionally{" "}
            <code className="font-mono text-xs">
              NEXT_PUBLIC_FLYRANK_BADGE_URL
            </code>{" "}
            from internship-badge.netlify.app) so the footer badge links
            directly to your verification page.
          </li>
          <li>
            Confirm the social-share preview, favicon, page titles, and open the
            final HTTPS URL on your phone once more.
          </li>
        </ol>
      </section>

      <div className="mt-10 overflow-hidden rounded-xl border border-border">
        <SiteFooter />
      </div>
    </main>
  );
}
