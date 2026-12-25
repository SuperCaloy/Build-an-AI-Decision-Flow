"use client";

import type { KeyboardEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { createRetryPayload, type RequestIssue } from "@/lib/runs/request";
import type { RunRecord, StepRecord } from "@/lib/runs/types";
import type { ValidationIssue } from "@/lib/workflow/validate";
import { validateWorkflowForRun } from "@/lib/workflow/validate";
import { selectEditorGraph, useEditorStore } from "@/store/editor-store";
import { formatDuration, shortId } from "./format";
import { RunStatusBadge } from "./RunStatusBadge";

export type RunPanelProps = {
  input: string;
  onInputChange: (value: string) => void;
  onRun: () => void;
  submitting: boolean;
  submitErrors: RequestIssue[];
  runWarnings: ValidationIssue[];
  displayedRun: RunRecord | null;
  isViewingHistory: boolean;
  isRunActive: boolean;
  pollError: string | null;
  onRetry: (run: RunRecord) => void;
  onInspectNode: (nodeId: string) => void;
  onReturnToLive: () => void;
  onOpenLogs: () => void;
};

function dedupeIssues<T extends { code: string; message: string }>(
  items: T[],
): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.code}:${item.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function StepOutcome({ step }: { step: StepRecord }) {
  if (step.status === "running") {
    return (
      <span
        data-testid={`step-outcome-${step.index}`}
        data-outcome="running"
        className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#7a5200]"
      >
        <span className="size-1.5 animate-pulse rounded-full bg-run" />
        Asking AI
      </span>
    );
  }
  if (step.status === "failed") {
    return (
      <span
        data-testid={`step-outcome-${step.index}`}
        data-outcome="failed"
        className="shrink-0 rounded-full bg-no-soft px-2 py-0.5 font-mono text-[10px] font-bold text-no"
      >
        Failed
      </span>
    );
  }
  const isYes = step.decision === "YES";
  return (
    <span
      data-testid={`step-outcome-${step.index}`}
      data-outcome={isYes ? "yes" : "no"}
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold text-white",
        isYes ? "bg-yes" : "bg-no",
      )}
    >
      {step.decision ?? "Done"}
    </span>
  );
}

export function RunPanel({
  input,
  onInputChange,
  onRun,
  submitting,
  submitErrors,
  runWarnings,
  displayedRun,
  isViewingHistory,
  isRunActive,
  pollError,
  onRetry,
  onInspectNode,
  onReturnToLive,
  onOpenLogs,
}: RunPanelProps) {
  const name = useEditorStore((state) => state.name);
  const nodes = useEditorStore((state) => state.nodes);
  const edges = useEditorStore((state) => state.edges);
  const startNodeId = useEditorStore((state) => state.startNodeId);

  // The subscriptions above exist so any graph edit re-renders this panel.
  // The canonical graph itself is read fresh from the store on each render.
  void edges;
  void startNodeId;
  const graph = selectEditorGraph(useEditorStore.getState());
  const validation = validateWorkflowForRun(graph);
  const missingName = name.trim().length === 0;
  const inputEmpty = input.trim().length === 0;

  const issues: RequestIssue[] = dedupeIssues([
    ...(missingName
      ? [
          {
            code: "EMPTY_NAME",
            message: "Give the workflow a name before running.",
          },
        ]
      : []),
    ...validation.errors,
    ...submitErrors,
  ]);

  const warnings: ValidationIssue[] = dedupeIssues([
    ...validation.warnings,
    ...runWarnings,
  ]);

  const blockedReason = missingName
    ? "Name the workflow to run it."
    : validation.errors.length > 0
      ? "Fix the errors above, then run the workflow."
      : inputEmpty
        ? "Enter an input to run."
        : null;
  const canRun = blockedReason === null && !submitting && !isRunActive;

  const retryPayload = displayedRun
    ? createRetryPayload(displayedRun, graph)
    : null;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (canRun) onRun();
    }
  };

  const failedStep = displayedRun?.steps.find(
    (step) => step.status === "failed",
  );
  const failedNodeId = displayedRun?.error?.nodeId ?? failedStep?.nodeId;
  const failedNodeLabel = failedNodeId
    ? (failedStep?.nodeLabel ??
      nodes.find((node) => node.id === failedNodeId)?.data.label ??
      failedNodeId)
    : null;

  return (
    <div className="space-y-5">
      {isViewingHistory && displayedRun ? (
        <div
          data-testid="viewing-banner"
          className="flex items-start gap-2.5 rounded-xl border border-run/50 bg-run-soft/70 px-3 py-2.5"
        >
          <Clock className="mt-0.5 size-4 shrink-0 text-[#8a5a00]" />
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-[#6d4700]">
              Viewing a past run from history.
            </p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#6d4700]/80">
              Canvas highlights and logs show this run, not the live workflow.
            </p>
          </div>
          <Button
            data-testid="return-to-live"
            size="sm"
            variant="outline"
            onClick={onReturnToLive}
            className="h-7 shrink-0 border-run/60 bg-white/70 px-2 text-[11px] text-[#6d4700] hover:bg-white"
          >
            Back to latest
          </Button>
        </div>
      ) : null}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="run-input" className="eyebrow text-slate-500">
            Input
          </label>
          <span className="font-mono text-[10px] text-muted-foreground">
            {input.length} / 8000
          </span>
        </div>
        <Textarea
          id="run-input"
          data-testid="run-input"
          value={input}
          maxLength={8000}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Paste a customer message, ticket, or question. Every node answers YES or NO about this input."
          className="min-h-[104px] resize-y bg-white text-[13px] leading-relaxed"
        />
        <p className="text-[11.5px] leading-snug text-muted-foreground">
          The same input goes to every decision node. Press Ctrl or Cmd + Enter
          to run.
        </p>
      </section>

      <section className="space-y-2.5">
        <Button
          data-testid="run-workflow"
          onClick={onRun}
          disabled={!canRun}
          className="h-10 w-full gap-2 rounded-xl bg-run text-[14px] font-semibold text-ink shadow-[0_10px_20px_-12px_rgba(255,176,32,0.9)] hover:bg-[#f5a60f] disabled:shadow-none"
        >
          <Play className="size-4" fill="currentColor" />
          {submitting
            ? "Starting run..."
            : isRunActive
              ? "Run in progress"
              : "Run workflow"}
        </Button>
        {blockedReason ? (
          <p
            data-testid="run-blocked-reason"
            className="text-[11.5px] text-muted-foreground"
          >
            {blockedReason}
          </p>
        ) : null}
        {issues.length > 0 ? (
          <ul
            data-testid="run-errors"
            className="space-y-1 rounded-xl border border-no/25 bg-no-soft/60 p-2.5"
          >
            {issues.map((issue, index) => {
              const clickable =
                issue.nodeId !== undefined &&
                nodes.some((node) => node.id === issue.nodeId);
              const body = (
                <>
                  <X className="mt-0.5 size-3.5 shrink-0" />
                  <span className="flex-1">{issue.message}</span>
                  {clickable ? (
                    <span className="shrink-0 font-mono text-[10px] underline decoration-dotted underline-offset-2">
                      Show
                    </span>
                  ) : null}
                </>
              );
              return (
                <li key={`${issue.code}-${index}`}>
                  {clickable ? (
                    <button
                      type="button"
                      data-testid={`run-error-${issue.code}`}
                      onClick={() => onInspectNode(issue.nodeId as string)}
                      className="flex w-full items-start gap-1.5 rounded-lg px-1 py-0.5 text-left text-[12px] leading-snug text-[#7a1d10] hover:bg-no/10"
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="flex items-start gap-1.5 px-1 py-0.5 text-[12px] leading-snug text-[#7a1d10]">
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {warnings.length > 0 ? (
          <ul
            data-testid="run-warnings"
            className="space-y-1 rounded-xl border border-run/40 bg-run-soft/50 p-2.5 text-[12px] leading-snug text-[#6d4700]"
          >
            {warnings.map((warning, index) => (
              <li
                key={`${warning.code}-${index}`}
                className="flex items-start gap-1.5"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{warning.message}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {pollError && isRunActive ? (
        <p className="rounded-lg border border-no/25 bg-no-soft/60 px-3 py-2 text-[12px] leading-snug text-[#7a1d10]">
          Live updates paused: {pollError}. Retrying...
        </p>
      ) : null}

      {displayedRun ? (
        <section
          data-testid="run-status"
          data-status={displayedRun.status}
          data-run-id={displayedRun.id}
          className="space-y-3 rounded-2xl border border-border bg-white p-4 shadow-[0_12px_28px_-22px_rgba(11,21,36,0.45)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RunStatusBadge status={displayedRun.status} />
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {displayedRun.id.startsWith("pending-")
                  ? "starting..."
                  : `run ${shortId(displayedRun.id)}`}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {displayedRun.finishedAt ? (
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {formatDuration(
                    displayedRun.startedAt ?? displayedRun.createdAt,
                    displayedRun.finishedAt,
                  )}
                </span>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                data-testid="open-logs"
                onClick={onOpenLogs}
                className="h-7 gap-1 px-2 text-[11.5px] text-slate-600 hover:bg-slate-100 hover:text-ink"
              >
                Open logs
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </div>

          {displayedRun.retryOf ? (
            <p className="text-[11.5px] leading-snug text-muted-foreground">
              Retry of run{" "}
              <span className="font-mono text-ink">
                {shortId(displayedRun.retryOf)}
              </span>
              , restarting at the failed node with the original input.
            </p>
          ) : null}

          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="eyebrow text-slate-400">Input</p>
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-slate-700">
              {displayedRun.input}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="eyebrow text-slate-500">Steps</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {displayedRun.steps.length}{" "}
                {displayedRun.steps.length === 1 ? "visit" : "visits"}
              </span>
            </div>

            {displayedRun.steps.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-[12px] text-muted-foreground">
                {displayedRun.status === "queued" ||
                displayedRun.status === "running" ? (
                  <>
                    <span className="size-1.5 animate-pulse rounded-full bg-run" />
                    <span>
                      {displayedRun.status === "queued"
                        ? "Queued. Waiting for the Inngest worker to pick up this run..."
                        : "Run started. Waiting for the first decision..."}
                    </span>
                  </>
                ) : (
                  <span>The run finished before any node was visited.</span>
                )}
              </div>
            ) : (
              <ol className="space-y-1.5">
                {displayedRun.steps.map((step) => (
                  <li
                    key={`${step.index}-${step.nodeId}`}
                    data-testid={`step-${step.index}`}
                    data-status={step.status}
                    className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-white px-2.5 py-2"
                  >
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 font-mono text-[10px] font-semibold text-slate-600">
                      {step.index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">
                          {step.nodeLabel}
                        </span>
                        <StepOutcome step={step} />
                      </div>
                      {step.status === "failed" && step.error ? (
                        <p className="mt-0.5 break-words text-[11.5px] leading-snug text-no">
                          {step.error}
                        </p>
                      ) : null}
                      {step.attempts && step.attempts > 1 ? (
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          Attempt {step.attempts}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {displayedRun.status === "failed" && displayedRun.error ? (
            <div
              data-testid="run-error-banner"
              className="rounded-xl border border-no/30 bg-no-soft/70 p-3"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-no" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-[#7a1d10]">
                    {failedNodeLabel
                      ? `Run failed at ${failedNodeLabel}`
                      : "Run failed"}
                  </p>
                  <p className="mt-1 break-words text-[12px] leading-relaxed text-[#7a1d10]/90">
                    {displayedRun.error.message}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-[#7a1d10]/70">
                    {displayedRun.error.code}
                  </p>
                </div>
              </div>
              {retryPayload ? (
                <>
                  <Button
                    data-testid="retry-run"
                    onClick={() => onRetry(displayedRun)}
                    disabled={submitting}
                    className="mt-3 h-9 w-full gap-1.5 bg-ink text-white hover:bg-ink/90"
                  >
                    <RotateCcw className="size-3.5" />
                    Retry from failed node
                  </Button>
                  <p className="mt-2 text-center text-[11px] leading-snug text-[#7a1d10]/75">
                    Uses the original input and the current canvas.
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[11.5px] leading-snug text-[#7a1d10]/80">
                  The failed node is not in the current workflow, so this run
                  cannot be retried here.
                </p>
              )}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-border bg-white/60 p-5 text-center">
          <div className="mx-auto grid size-9 place-items-center rounded-full bg-slate-100 text-slate-500">
            <Play className="size-4" />
          </div>
          <p className="mt-2.5 text-[13px] font-medium text-ink">No run yet</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            Start a run to watch each YES or NO decision light up the canvas,
            one Inngest step at a time.
          </p>
        </section>
      )}
    </div>
  );
}
