type FlyRankBadgeProps = {
  verifyUrl: string;
  badgeImageUrl?: string | null;
};

export function FlyRankBadge({ verifyUrl, badgeImageUrl }: FlyRankBadgeProps) {
  return (
    <a
      href={verifyUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="flyrank-graduate-badge"
      aria-label="Verify FlyRank AI Internship Graduate badge"
      className="inline-flex shrink-0 items-center gap-2 rounded-md border border-border bg-white px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-ink/40 hover:bg-slate-50"
    >
      {badgeImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={badgeImageUrl}
          alt="FlyRank Graduate Badge"
          className="h-5 w-auto object-contain"
        />
      ) : (
        <>
          <span
            aria-hidden="true"
            className="grid size-4 place-items-center rounded-sm bg-ink text-run"
          >
            <svg
              viewBox="0 0 16 16"
              className="size-3"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M3.5 8.5L6.5 11.5L12.5 4.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink">
            FlyRank Graduate
          </span>
        </>
      )}
    </a>
  );
}
