import { z } from "zod";
import {
  WorkflowGraphSchema,
  type WorkflowGraph,
} from "@/lib/workflow/schema";
import {
  validateWorkflowForRun,
  type ValidationIssue,
} from "@/lib/workflow/validate";
import type { RunRecord } from "./types";

export const RunRequestSchema = z.object({
  workflowId: z.string().trim().min(1).optional(),
  workflowName: z
    .string()
    .trim()
    .min(1, "Workflow name is required.")
    .max(120, "Workflow name is too long."),
  graph: WorkflowGraphSchema,
  input: z
    .string()
    .trim()
    .min(1, "Enter some input before running the workflow.")
    .max(8000, "Input is too long (8000 characters max)."),
  startNodeId: z.string().trim().min(1).optional(),
  retryOf: z.string().trim().min(1).optional(),
});

export type RunRequest = z.infer<typeof RunRequestSchema>;

export type RequestIssue = {
  code: string;
  message: string;
  nodeId?: string;
  edgeId?: string;
};

export type PreparedRunRequest = {
  workflowId?: string;
  workflowName: string;
  graph: WorkflowGraph;
  input: string;
  startNodeId: string;
  retryOf?: string;
  warnings: ValidationIssue[];
};

export type PrepareRunRequestResult =
  | { ok: true; value: PreparedRunRequest }
  | { ok: false; errors: RequestIssue[] };

/**
 * Validate a POST /api/workflows/run body: shape via Zod, then business rules.
 * An explicit startNodeId overrides graph.startNodeId (used by retry runs).
 */
export function prepareRunRequest(raw: unknown): PrepareRunRequestResult {
  const parsed = RunRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        code: "INVALID_REQUEST",
        message:
          issue.path.length > 0
            ? `${issue.path.join(".")}: ${issue.message}`
            : issue.message,
      })),
    };
  }

  const startNodeId = parsed.data.startNodeId ?? parsed.data.graph.startNodeId;
  const graph: WorkflowGraph = { ...parsed.data.graph, startNodeId };
  const validation = validateWorkflowForRun(graph);
  if (!validation.ok) {
    return { ok: false, errors: validation.errors };
  }

  return {
    ok: true,
    value: {
      workflowId: parsed.data.workflowId,
      workflowName: parsed.data.workflowName,
      graph,
      input: parsed.data.input,
      startNodeId,
      retryOf: parsed.data.retryOf,
      warnings: validation.warnings,
    },
  };
}

export type RetryPayload = {
  workflowId?: string;
  workflowName: string;
  graph: WorkflowGraph;
  input: string;
  startNodeId: string;
  retryOf: string;
};

/**
 * Build the run request that retries a failed run at its failed node,
 * reusing the original input and the current graph.
 */
export function createRetryPayload(
  run: RunRecord,
  graph: WorkflowGraph,
): RetryPayload | null {
  if (run.status !== "failed") return null;
  const nodeId = run.error?.nodeId;
  if (!nodeId) return null;
  if (!graph.nodes.some((node) => node.id === nodeId)) return null;

  return {
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    graph,
    input: run.input,
    startNodeId: nodeId,
    retryOf: run.id,
  };
}
