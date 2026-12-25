import type { RunRecord } from "./types";

export type LogLevel = "info" | "decision" | "success" | "error";

export type RunLogLine = {
  id: string;
  at: string;
  level: LogLevel;
  stepIndex?: number;
  message: string;
};

export type NodeVisualStatus = "idle" | "running" | "yes" | "no" | "failed";

export type RunVisualState = {
  nodeStatus: Record<string, NodeVisualStatus>;
  traversedEdgeIds: string[];
  activeEdgeId: string | null;
  failedNodeId: string | null;
};

export const EMPTY_VISUAL_STATE: RunVisualState = {
  nodeStatus: {},
  traversedEdgeIds: [],
  activeEdgeId: null,
  failedNodeId: null,
};

export function deriveLogs(run: RunRecord | null): RunLogLine[] {
  if (!run) return [];

  const lines: RunLogLine[] = [];
  lines.push({
    id: "queued",
    at: run.createdAt,
    level: "info",
    message: `Run queued for workflow "${run.workflowName}".`,
  });

  if (run.startedAt) {
    lines.push({
      id: "started",
      at: run.startedAt,
      level: "info",
      message: `Run started at node "${run.startNodeId}".`,
    });
  }

  for (const step of run.steps) {
    const prefix = `Step ${step.index + 1} [${step.nodeLabel}]`;

    if (step.status === "succeeded" && step.decision) {
      lines.push({
        id: `step-${step.index}-ask`,
        at: step.startedAt,
        level: "info",
        stepIndex: step.index,
        message: `${prefix} asked: ${step.prompt}`,
      });
      const branch = step.decision === "YES" ? "YES" : "NO";
      const follow = step.nextNodeId
        ? `following the ${branch} edge.`
        : `no ${branch} edge connected, ending the run.`;
      lines.push({
        id: `step-${step.index}-decision`,
        at: step.finishedAt ?? step.startedAt,
        level: "decision",
        stepIndex: step.index,
        message: `${prefix}: Decision: ${step.decision}, ${follow}`,
      });
    } else if (step.status === "failed") {
      lines.push({
        id: `step-${step.index}-ask`,
        at: step.startedAt,
        level: "info",
        stepIndex: step.index,
        message: `${prefix} executing: ${step.prompt}`,
      });
      lines.push({
        id: `step-${step.index}-error`,
        at: step.finishedAt ?? step.startedAt,
        level: "error",
        stepIndex: step.index,
        message: `${prefix} failed: ${step.error ?? "Unknown error"}`,
      });
    } else if (step.status === "running") {
      lines.push({
        id: `step-${step.index}-ask`,
        at: step.startedAt,
        level: "info",
        stepIndex: step.index,
        message: `${prefix} executing: ${step.prompt}`,
      });
    }
  }

  if (run.status === "completed") {
    lines.push({
      id: "completed",
      at: run.finishedAt ?? run.createdAt,
      level: "success",
      message: "Run completed.",
    });
  } else if (run.status === "failed") {
    lines.push({
      id: "failed",
      at: run.finishedAt ?? run.createdAt,
      level: "error",
      message: `Run failed: ${run.error?.message ?? "Unknown error"}`,
    });
  }

  return lines;
}

export function deriveVisualState(run: RunRecord | null): RunVisualState {
  if (!run) return { ...EMPTY_VISUAL_STATE, nodeStatus: {}, traversedEdgeIds: [] };

  const nodeStatus: Record<string, NodeVisualStatus> = {};
  const traversedEdgeIds: string[] = [];
  let failedNodeId: string | null = null;

  for (const step of run.steps) {
    if (step.status === "running") {
      nodeStatus[step.nodeId] = "running";
    } else if (step.status === "failed") {
      nodeStatus[step.nodeId] = "failed";
      failedNodeId = step.nodeId;
    } else if (step.status === "succeeded") {
      nodeStatus[step.nodeId] =
        step.decision === "YES" ? "yes" : step.decision === "NO" ? "no" : "idle";
      if (step.edgeId && !traversedEdgeIds.includes(step.edgeId)) {
        traversedEdgeIds.push(step.edgeId);
      }
    }
  }

  let activeEdgeId: string | null = null;
  if (run.status === "running") {
    const runningIndex = run.steps.findIndex((step) => step.status === "running");
    if (runningIndex > 0) {
      activeEdgeId = run.steps[runningIndex - 1].edgeId ?? null;
    } else if (runningIndex === -1 && run.steps.length > 0) {
      activeEdgeId = run.steps[run.steps.length - 1].edgeId ?? null;
    }
  }

  return { nodeStatus, traversedEdgeIds, activeEdgeId, failedNodeId };
}
