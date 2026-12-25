import type { Decision } from "@/lib/workflow/schema";

export type RunStatus = "queued" | "running" | "completed" | "failed";
export type StepStatus = "running" | "succeeded" | "failed";

export type StepRecord = {
  index: number;
  nodeId: string;
  nodeLabel: string;
  prompt: string;
  status: StepStatus;
  decision?: Decision;
  nextNodeId?: string | null;
  edgeId?: string | null;
  attempts?: number;
  error?: string;
  startedAt: string;
  finishedAt?: string;
};

export type RunError = {
  code: string;
  message: string;
  nodeId?: string;
};

export type RunRecord = {
  id: string;
  workflowId?: string;
  workflowName: string;
  status: RunStatus;
  input: string;
  startNodeId: string;
  retryOf?: string;
  steps: StepRecord[];
  error?: RunError;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
};

export type RunSummary = {
  id: string;
  workflowId?: string;
  workflowName: string;
  status: RunStatus;
  input: string;
  createdAt: string;
  finishedAt?: string;
  stepCount: number;
  error?: RunError;
};

export interface RunStore {
  create(run: RunRecord): Promise<RunRecord>;
  get(id: string): Promise<RunRecord | null>;
  update(id: string, updater: (run: RunRecord) => RunRecord): Promise<RunRecord>;
  list(limit?: number): Promise<RunSummary[]>;
}

export function toRunSummary(run: RunRecord): RunSummary {
  return {
    id: run.id,
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    status: run.status,
    input: run.input,
    createdAt: run.createdAt,
    finishedAt: run.finishedAt,
    stepCount: run.steps.length,
    error: run.error,
  };
}

export function isTerminalStatus(status: RunStatus): boolean {
  return status === "completed" || status === "failed";
}
