"use client";

import { cn } from "@/lib/utils";
import type { RunStatus } from "@/lib/runs/types";

const STATUS_STYLES: Record<RunStatus, { label: string; className: string; dot: string }> = {
  queued: {
    label: "Queued",
    className: "border-slate-200 bg-slate-100 text-slate-600",
    dot: "bg-slate-400",
  },
  running: {
    label: "Running",
    className: "border-run/50 bg-run-soft text-[#7a5200]",
    dot: "animate-pulse bg-[#b97a00]",
  },
  completed: {
    label: "Completed",
    className: "border-yes/25 bg-yes-soft text-yes",
    dot: "bg-yes",
  },
  failed: {
    label: "Failed",
    className: "border-no/25 bg-no-soft text-no",
    dot: "bg-no",
  },
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const config = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.09em]",
        config.className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", config.dot)} />
      {config.label}
    </span>
  );
}
