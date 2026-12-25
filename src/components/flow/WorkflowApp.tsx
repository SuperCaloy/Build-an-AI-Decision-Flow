"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { GitFork } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { EMPTY_VISUAL_STATE, deriveVisualState } from "@/lib/runs/logs";
import { createRetryPayload, type RequestIssue } from "@/lib/runs/request";
import {
  isTerminalStatus,
  type RunRecord,
  type RunSummary,
} from "@/lib/runs/types";
import { parseWorkflowExport, serializeWorkflow } from "@/lib/workflow/export";
import type { WorkflowGraph } from "@/lib/workflow/schema";
import type { ValidationIssue } from "@/lib/workflow/validate";
import { validateWorkflowForRun } from "@/lib/workflow/validate";
import { selectEditorGraph, useEditorStore } from "@/store/editor-store";
import { SiteFooter } from "@/components/launch/SiteFooter";
import { HistoryPanel } from "./HistoryPanel";
import { LogsPanel } from "./LogsPanel";
import { NodeInspector } from "./NodeInspector";
import { RunPanel } from "./RunPanel";
import { RunVisualContext } from "./run-visual-context";
import { WorkflowCanvas } from "./WorkflowCanvas";
import { WorkflowHeader } from "./WorkflowHeader";
import { WorkflowLibraryDialog } from "./WorkflowLibraryDialog";

type SidebarTab = "node" | "run" | "logs" | "history";

type SubmitPayload = {
  workflowId?: string;
  workflowName: string;
  graph: WorkflowGraph;
  input: string;
  startNodeId?: string;
  retryOf?: string;
};

type RunResponse = {
  runId?: string;
  warnings?: ValidationIssue[];
  errors?: RequestIssue[];
};

const POLL_INTERVAL_MS = 500;
const POLL_RETRY_MS = 1000;

async function fetchRunHistory(): Promise<RunSummary[]> {
  const response = await fetch("/api/runs?limit=25", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }
  const payload = (await response.json()) as { runs: RunSummary[] };
  return payload.runs;
}

function BootSplash() {
  return (
    <div className="grid min-h-screen place-items-center bg-paper">
      <div className="flex flex-col items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-ink text-run">
          <GitFork className="size-5" />
        </span>
        <p className="font-display text-[30px] leading-none tracking-[-0.01em] text-ink">
          Decision Flow
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
          Loading your canvas
        </p>
      </div>
    </div>
  );
}

function WorkflowWorkspace() {
  const [activeTab, setActiveTab] = useState<SidebarTab>("run");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [submitErrors, setSubmitErrors] = useState<RequestIssue[]>([]);
  const [runWarnings, setRunWarnings] = useState<ValidationIssue[]>([]);
  const [liveRun, setLiveRun] = useState<RunRecord | null>(null);
  const [liveRunId, setLiveRunId] = useState<string | null>(null);
  const [viewedRun, setViewedRun] = useState<RunRecord | null>(null);
  const [history, setHistory] = useState<RunSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);

  const refreshHistory = useCallback(async () => {
    try {
      const runs = await fetchRunHistory();
      setHistory(runs);
      setHistoryError(null);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Initial load. State is only set from promise callbacks, never
  // synchronously inside the effect body.
  useEffect(() => {
    let cancelled = false;
    fetchRunHistory()
      .then((runs) => {
        if (cancelled) return;
        setHistory(runs);
        setHistoryError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setHistoryError(
          error instanceof Error ? error.message : "Unknown error",
        );
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefreshHistory = () => {
    setHistoryLoading(true);
    void refreshHistory();
  };

  // Poll the live run until it finishes. The timer is scheduled after each
  // response so a slow server never stacks overlapping requests.
  useEffect(() => {
    if (!liveRunId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;

    const poll = async () => {
      try {
        const response = await fetch(`/api/runs/${liveRunId}`, {
          cache: "no-store",
        });
        if (cancelled) return;
        if (response.status === 404) {
          setLiveRun((current) => (current?.id === liveRunId ? null : current));
          setLiveRunId(null);
          void refreshHistory();
          return;
        }
        if (!response.ok) {
          throw new Error(`Request failed with ${response.status}`);
        }
        const payload = (await response.json()) as { run: RunRecord };
        if (cancelled) return;
        failures = 0;
        setPollError(null);
        setLiveRun(payload.run);
        if (isTerminalStatus(payload.run.status)) {
          setLiveRunId(null);
          void refreshHistory();
          return;
        }
        timer = setTimeout(poll, POLL_INTERVAL_MS);
      } catch (error) {
        if (cancelled) return;
        failures += 1;
        if (failures >= 2) {
          setPollError(
            error instanceof Error ? error.message : "Could not reach the server",
          );
        }
        timer = setTimeout(poll, POLL_RETRY_MS);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [liveRunId, refreshHistory]);

  const liveIsActive = liveRun !== null && !isTerminalStatus(liveRun.status);
  const activeRun = liveIsActive ? liveRun : null;
  const displayedRun = activeRun ?? viewedRun ?? liveRun;
  const isViewingHistory =
    !liveIsActive && viewedRun !== null && viewedRun.id !== liveRun?.id;
  const visualState = useMemo(
    () => (displayedRun ? deriveVisualState(displayedRun) : EMPTY_VISUAL_STATE),
    [displayedRun],
  );

  const submitRun = async (payload: SubmitPayload) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    const previous = liveRun;
    const pendingId = `pending-${Date.now()}`;
    const optimistic: RunRecord = {
      id: pendingId,
      workflowId: payload.workflowId,
      workflowName: payload.workflowName,
      status: "queued",
      input: payload.input,
      startNodeId: payload.startNodeId ?? payload.graph.startNodeId,
      retryOf: payload.retryOf,
      steps: [],
      createdAt: new Date().toISOString(),
    };

    setSubmitting(true);
    setSubmitErrors([]);
    setRunWarnings([]);
    setPollError(null);
    setViewedRun(null);
    setActiveTab("run");
    setLiveRun(optimistic);
    setLiveRunId(null);

    try {
      const response = await fetch("/api/workflows/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as RunResponse | null;

      if (!response.ok || !data?.runId) {
        const errors: RequestIssue[] =
          data?.errors && data.errors.length > 0
            ? data.errors
            : [
                {
                  code: "REQUEST_FAILED",
                  message: `Could not start the run (HTTP ${response.status}).`,
                },
              ];
        setSubmitErrors(errors);
        setLiveRun(previous);
        if (response.status === 502 || response.status === 503) {
          toast.error(errors[0]?.message ?? "Could not start the run.");
        }
        return;
      }

      const runId = data.runId;
      setRunWarnings(data.warnings ?? []);
      setLiveRun((current) =>
        current && current.id === pendingId ? { ...current, id: runId } : current,
      );
      setLiveRunId(runId);
      void refreshHistory();
    } catch (error) {
      setSubmitErrors([
        {
          code: "NETWORK",
          message:
            error instanceof Error
              ? `Network error: ${error.message}`
              : "Network error while starting the run.",
        },
      ]);
      setLiveRun(previous);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleRun = () => {
    const state = useEditorStore.getState();
    const graph = selectEditorGraph(state);
    const workflowName = state.name.trim();
    const validation = validateWorkflowForRun(graph);
    if (!workflowName || !validation.ok) {
      setActiveTab("run");
      return;
    }
    const trimmedInput = input.trim();
    if (!trimmedInput) {
      setSubmitErrors([
        { code: "EMPTY_INPUT", message: "Enter an input before running the workflow." },
      ]);
      return;
    }
    void submitRun({
      workflowId: state.workflowId,
      workflowName,
      graph,
      input: trimmedInput,
    });
  };

  const handleRetry = (run: RunRecord) => {
    const graph = selectEditorGraph(useEditorStore.getState());
    const payload = createRetryPayload(run, graph);
    if (!payload) {
      toast.error("This run cannot be retried from the current workflow.");
      return;
    }
    void submitRun(payload);
  };

  const handleSelectHistory = async (runId: string) => {
    if (liveIsActive) {
      toast.info(
        "A run is in progress. Wait for it to finish before opening an older run.",
      );
      return;
    }
    if (liveRun && runId === liveRun.id) {
      setViewedRun(null);
      setActiveTab("run");
      return;
    }
    try {
      const response = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Request failed with ${response.status}`);
      }
      const payload = (await response.json()) as { run: RunRecord };
      setViewedRun(payload.run);
      setActiveTab("run");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Could not load run: ${error.message}`
          : "Could not load run.",
      );
    }
  };

  const handleReturnToLive = () => {
    setViewedRun(null);
    setActiveTab("run");
  };

  const handleInspectNode = (nodeId: string) => {
    useEditorStore.getState().setSelectedNode(nodeId);
    setActiveTab("node");
  };

  // Any action that selects a node from the canvas should reveal the inspector.
  const showInspector = () => setActiveTab("node");

  const handleWorkflowReplaced = () => {
    setViewedRun(null);
    setSubmitErrors([]);
    setRunWarnings([]);
    setPollError(null);
    setActiveTab("node");
    setFitSignal((value) => value + 1);
    if (liveRun && isTerminalStatus(liveRun.status)) {
      setLiveRun(null);
      setLiveRunId(null);
    }
  };

  const handleExport = () => {
    const state = useEditorStore.getState();
    const graph = selectEditorGraph(state);
    const name = state.name.trim() || "Untitled workflow";
    const json = serializeWorkflow({ name, graph });
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "workflow";
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slug}.flow.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`Exported "${name}".`);
  };

  const handleImportText = (text: string, fileName: string) => {
    const parsed = parseWorkflowExport(text);
    if (!parsed.ok) {
      toast.error(`Could not import ${fileName}.`, {
        description: parsed.errors.slice(0, 3).join(" "),
      });
      return;
    }
    useEditorStore
      .getState()
      .loadWorkflow(undefined, parsed.data.name, parsed.data.graph);
    handleWorkflowReplaced();
    toast.success(`Imported "${parsed.data.name}".`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper lg:h-screen lg:overflow-hidden">
      <WorkflowHeader
        onOpenLibrary={() => setLibraryOpen(true)}
        onExport={handleExport}
        onImportText={handleImportText}
      />

      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        <main className="relative h-[56vh] min-h-[420px] shrink-0 lg:h-auto lg:min-h-0 lg:flex-1">
          <RunVisualContext.Provider value={visualState}>
            <WorkflowCanvas
              fitSignal={fitSignal}
              onInspectNode={showInspector}
            />
          </RunVisualContext.Provider>
        </main>

        <aside className="flex h-[64vh] min-h-[440px] shrink-0 flex-col border-t border-border bg-card lg:h-auto lg:min-h-0 lg:w-[400px] lg:flex-none lg:border-l lg:border-t-0">
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as SidebarTab)}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <div className="border-b border-border bg-white px-3 py-3">
              <TabsList className="grid w-full grid-cols-4 gap-0.5 rounded-xl bg-slate-100 p-1">
                <TabsTrigger
                  value="node"
                  data-testid="tab-node"
                  className="text-[12.5px]"
                >
                  Node
                </TabsTrigger>
                <TabsTrigger
                  value="run"
                  data-testid="tab-run"
                  className="gap-1.5 text-[12.5px]"
                >
                  {liveIsActive ? (
                    <span className="size-1.5 animate-pulse rounded-full bg-[#b97a00]" />
                  ) : null}
                  Run
                </TabsTrigger>
                <TabsTrigger
                  value="logs"
                  data-testid="tab-logs"
                  className="text-[12.5px]"
                >
                  Logs
                </TabsTrigger>
                <TabsTrigger
                  value="history"
                  data-testid="tab-history"
                  className="gap-1 text-[12.5px]"
                >
                  History
                  {history.length > 0 ? (
                    <span
                      className={cn(
                        "rounded-full bg-slate-200 px-1.5 font-mono text-[9.5px] font-semibold leading-4 text-slate-600",
                      )}
                    >
                      {history.length}
                    </span>
                  ) : null}
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent
              value="node"
              data-testid="panel-node"
              className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5"
            >
              <NodeInspector />
            </TabsContent>

            <TabsContent
              value="run"
              data-testid="panel-run"
              className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5"
            >
              <RunPanel
                input={input}
                onInputChange={setInput}
                onRun={handleRun}
                submitting={submitting}
                submitErrors={submitErrors}
                runWarnings={runWarnings}
                displayedRun={displayedRun}
                isViewingHistory={isViewingHistory}
                isRunActive={liveIsActive}
                pollError={pollError}
                onRetry={handleRetry}
                onInspectNode={handleInspectNode}
                onReturnToLive={handleReturnToLive}
                onOpenLogs={() => setActiveTab("logs")}
              />
            </TabsContent>

            <TabsContent
              value="logs"
              data-testid="panel-logs"
              className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 py-5"
            >
              <LogsPanel run={displayedRun} isViewingHistory={isViewingHistory} />
            </TabsContent>

            <TabsContent
              value="history"
              data-testid="panel-history"
              className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5"
            >
              <HistoryPanel
                runs={history}
                loading={historyLoading}
                error={historyError}
                selectedRunId={displayedRun?.id ?? null}
                liveRunId={liveRun?.id ?? null}
                onRefresh={handleRefreshHistory}
                onSelect={(runId) => void handleSelectHistory(runId)}
              />
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <SiteFooter />

      <WorkflowLibraryDialog
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        onWorkflowReplaced={handleWorkflowReplaced}
      />
    </div>
  );
}

export function WorkflowApp() {
  // The editor store rehydrates from localStorage, so the canvas renders only
  // after mount to keep server and client markup identical. The server
  // snapshot is false, the client snapshot is true, and nothing subscribes.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!mounted) return <BootSplash />;
  return <WorkflowWorkspace />;
}
