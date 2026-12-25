import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/launch/SiteFooter";
import { HARDENING_FINDINGS, SEO_CHECKLIST } from "@/lib/hardening/report";

export const metadata: Metadata = {
  title: "Hardening Report",
  description:
    "Honest triage of fixed edge cases, known limitations, and SEO/meta checks for Decision Flow.",
};

export default function HardeningPage() {
  const fixed = HARDENING_FINDINGS.filter((item) => item.status === "fixed");
  const known = HARDENING_FINDINGS.filter(
    (item) => item.status === "known-limitation",
  );

  return (
    <main className="mx-auto max-w-4xl px-6 py-12 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate-500">
            Break Your Own Site
          </p>
          <h1 className="mt-1 font-display text-4xl leading-tight">
            Hardening Report
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Honest list of edge cases found in Decision Flow, triaged into
            fix-now items and documented known limitations.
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
          <p className="font-mono text-xs uppercase text-slate-500">Fixed</p>
          <p className="mt-1 text-3xl font-semibold text-yes">{fixed.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4">
          <p className="font-mono text-xs uppercase text-slate-500">
            Known limitations
          </p>
          <p className="mt-1 text-3xl font-semibold text-[#8a5a00]">
            {known.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4">
          <p className="font-mono text-xs uppercase text-slate-500">
            SEO checks ready
          </p>
          <p className="mt-1 text-3xl font-semibold text-ink">
            {SEO_CHECKLIST.filter((item) => item.status === "done").length}/
            {SEO_CHECKLIST.length}
          </p>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Fixed (fix-now)</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">What broke</th>
                <th className="px-4 py-3">Fix applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {fixed.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-yes">
                    {item.id}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium">
                    {item.area}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{item.summary}</td>
                  <td className="px-4 py-3 text-slate-800">{item.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Known limitations</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Limitation</th>
                <th className="px-4 py-3">Next step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {known.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#8a5a00]">
                    {item.id}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium">
                    {item.area}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{item.summary}</td>
                  <td className="px-4 py-3 text-slate-800">{item.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">SEO &amp; findability</h2>
        <ul className="mt-3 space-y-2">
          {SEO_CHECKLIST.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-white px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-ink">{item.label}</p>
                <p className="text-slate-600">{item.detail}</p>
              </div>
              <span
                className={
                  item.status === "done"
                    ? "rounded-full bg-yes/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-yes"
                    : "rounded-full bg-run/20 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#7a5200]"
                }
              >
                {item.status === "done" ? "Ready" : "After deploy"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10 overflow-hidden rounded-xl border border-border">
        <SiteFooter />
      </div>
    </main>
  );
}
