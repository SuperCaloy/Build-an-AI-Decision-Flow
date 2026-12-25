import Link from "next/link";
import { resolveLaunchConfig } from "@/lib/launch/config";
import { FlyRankBadge } from "./FlyRankBadge";

export function SiteFooter() {
  const config = resolveLaunchConfig({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_FLYRANK_VERIFY_URL: process.env.NEXT_PUBLIC_FLYRANK_VERIFY_URL,
    NEXT_PUBLIC_FLYRANK_BADGE_URL: process.env.NEXT_PUBLIC_FLYRANK_BADGE_URL,
  });

  return (
    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-white px-4 py-2 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
          Decision Flow
        </span>
        <Link href="/" className="hover:text-ink">
          Editor
        </Link>
        <Link href="/hardening" className="hover:text-ink">
          Hardening
        </Link>
        <Link href="/launch" className="hover:text-ink">
          Launch
        </Link>
      </div>

      <FlyRankBadge
        verifyUrl={config.verifyUrl}
        badgeImageUrl={config.badgeImageUrl}
      />
    </footer>
  );
}
