"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RunSummary } from "@/lib/runs/types";
import { formatDateTime, shortId } from "./format";
import { RunStatusBadge } from "./RunStatusBadge";

export type HistoryPanelProps = {
  runs: RunSummary[];
  loading: boolean;
  error: string | null;
  selectedRunId: string | null;
  liveRunId: string | null;
  onRefresh: () => void;
  onSelect: (runId: string) => void;
};

export function HistoryPanel({
  runs,
  loading,
  error,
  selectedRunId,
  liveRunId,
  onRefresh,
  onSelect,
}: HistoryPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="eyebrow text-slate-500">Recent runs</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">
            Select a run to replay it on the canvas and in the logs.
          </p>
        </div>
        <Button
          data-testid="refresh-history"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
          className="h-8 shrink-0 gap-1.5 bg-white text-[12px]"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {error ? (
        <div className="rounded-xl border border-no/25 bg-no-soft/60 px-3 py-2 text-[12px] leading-snug text-[#7a1d10]">
          Could not load history: {error}
        </div>
      ) : null}

      {loading && runs.length === 0 ? (
        <div className="space-y-2" aria-hidden="true">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-[96px] animate-pulse rounded-xl border border-border bg-white/70"
            />
          ))}
        </div>
      ) : runs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white/60 p-6 text-center">
          <p className="text-[13px] font-medium text-ink">No runs yet</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            Run the workflow from the Run tab. Every attempt is kept here so you
            can replay it later, even after the live run moves on.
          </p>
        </div>
      ) : (
        <div data-testid="history-list" className="space-y-2">
          {runs.map((run) => {
            const selected = selectedRunId === run.id;
            const isLatest = liveRunId === run.id;
            return (
              <button
                key={run.id}
                type="button"
                data-testid="history-row"
                data-run-id={run.id}
                data-selected={selected ? "true" : "false"}
                aria-pressed={selected}
                onClick={() => onSelect(run.id)}
                className={cn(
                  "block w-full rounded-xl border bg-white p-3 text-left transition-colors",
                  selected
                    ? "border-run ring-1 ring-run/50"
                    : "border-border hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <RunStatusBadge status={run.status} />
                    {isLatest ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                        Latest
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    {formatDateTime(run.createdAt)}
                  </span>
                </span>
                <span className="mt-2 line-clamp-2 block text-[13px] leading-snug text-ink">
                  {run.input}
                </span>
                <span className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
                  <span className="truncate">{run.workflowName}</span>
                  <span className="shrink-0">
                    {run.stepCount} {run.stepCount === 1 ? "step" : "steps"} /{" "}
                    {shortId(run.id)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
