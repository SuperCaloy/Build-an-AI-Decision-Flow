"use client";

import { useEffect, useMemo, useRef } from "react";
import { deriveLogs, type LogLevel } from "@/lib/runs/logs";
import type { RunRecord } from "@/lib/runs/types";
import { cn } from "@/lib/utils";
import { formatClock, shortId } from "./format";

const LEVEL_DOT: Record<LogLevel, string> = {
  info: "bg-slate-500",
  decision: "bg-run",
  success: "bg-emerald-400",
  error: "bg-red-400",
};

const LEVEL_TEXT: Record<LogLevel, string> = {
  info: "text-slate-200",
  decision: "text-amber-200",
  success: "text-emerald-300",
  error: "text-red-300",
};

export type LogsPanelProps = {
  run: RunRecord | null;
  isViewingHistory: boolean;
};

export function LogsPanel({ run, isViewingHistory }: LogsPanelProps) {
  const lines = useMemo(() => deriveLogs(run), [run]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineCount = lines.length;
  const runId = run?.id;

  // Keep the newest line in view as steps append, or when a new run starts.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lineCount, runId]);

  const isActive = run?.status === "queued" || run?.status === "running";

  return (
    <div className="flex h-full min-h-[360px] flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="eyebrow text-slate-500">Execution log</p>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            {run ? (
              <>
                Run{" "}
                <span className="font-mono text-ink">
                  {run.id.startsWith("pending-") ? "starting..." : shortId(run.id)}
                </span>{" "}
                / {run.steps.length}{" "}
                {run.steps.length === 1 ? "step" : "steps"}
              </>
            ) : (
              "No run selected"
            )}
          </p>
        </div>
        {isViewingHistory && run ? (
          <span className="shrink-0 rounded-full border border-run/50 bg-run-soft px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#6d4700]">
            Past run
          </span>
        ) : null}
      </div>

      <div
        ref={scrollRef}
        data-testid="logs-scroll"
        data-run-id={run?.id ?? ""}
        className="console-scroll min-h-[320px] flex-1 overflow-y-auto rounded-2xl bg-ink p-4 font-mono text-[11.5px] leading-relaxed text-slate-200 shadow-[0_16px_36px_-24px_rgba(11,21,36,0.9)]"
      >
        {lines.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 py-10 text-center">
            <span className="font-mono text-[11px] text-slate-500">
              $ waiting for a run
            </span>
            <p className="max-w-[240px] text-[12px] leading-relaxed text-slate-400">
              Start a run and each decision step will be logged here as it
              happens.
            </p>
          </div>
        ) : (
          <ol className="space-y-1.5">
            {lines.map((line) => (
              <li
                key={line.id}
                data-testid="log-line"
                data-level={line.level}
                className="flex items-start gap-2.5"
              >
                <span className="shrink-0 tabular-nums text-slate-500">
                  {formatClock(line.at)}
                </span>
                <span
                  className={cn(
                    "mt-[6px] size-1.5 shrink-0 rounded-full",
                    LEVEL_DOT[line.level],
                  )}
                />
                <span
                  className={cn(
                    "min-w-0 flex-1 whitespace-pre-wrap break-words",
                    LEVEL_TEXT[line.level],
                  )}
                >
                  {line.message}
                </span>
              </li>
            ))}
            {isActive ? (
              <li className="flex items-start gap-2.5 text-slate-500">
                <span className="w-[58px] shrink-0" />
                <span className="mt-[6px] size-1.5 shrink-0 animate-pulse rounded-full bg-run" />
                <span className="min-w-0 flex-1">
                  listening for the next step...
                </span>
              </li>
            ) : null}
          </ol>
        )}
      </div>
    </div>
  );
}
