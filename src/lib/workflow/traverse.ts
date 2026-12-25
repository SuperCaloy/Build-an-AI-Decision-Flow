import { NonRetriableError } from "inngest";
import {
  DecisionConfigError,
  type DecisionContext,
  type DecisionHistoryEntry,
} from "@/lib/ai/decide";
import type { RunStore, RunRecord, StepRecord } from "@/lib/runs/types";
import type { Decision, WorkflowEdge, WorkflowGraph } from "./schema";

export type StepRunner = <T>(id: string, fn: () => Promise<T>) => Promise<T>;
export type WorkflowDecider = (context: DecisionContext) => Promise<Decision>;

export type TraverseWorkflowOptions = {
  runId: string;
  graph: WorkflowGraph;
  input: string;
  startNodeId: string;
  decide: WorkflowDecider;
  store: RunStore;
  runStep: StepRunner;
  maxSteps?: number;
  now?: () => string;
};

type NodeOutcome = {
  decision: Decision;
  edgeId: string | null;
  nextNodeId: string | null;
};

export class WorkflowRunError extends Error {
  readonly code: string;
  readonly nodeId?: string;

  constructor(code: string, message: string, nodeId?: string) {
    super(message);
    this.name = "WorkflowRunError";
    this.code = code;
    this.nodeId = nodeId;
  }
}

export function pickBranchEdge(
  graph: Pick<WorkflowGraph, "edges">,
  nodeId: string,
  decision: Decision,
): WorkflowEdge | null {
  const branch = decision === "YES" ? "yes" : "no";
  return (
    graph.edges.find(
      (edge) =>
        edge.source === nodeId &&
        edge.sourceHandle === branch &&
        edge.data?.branch === branch,
    ) ?? null
  );
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Unknown error";
}

function errorCode(error: unknown): string {
  if (error instanceof DecisionConfigError) return "AI_CONFIG";
  if (error instanceof WorkflowRunError) return error.code;
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code.length > 0 ? code : "NODE_ERROR";
}

/**
 * Walk the graph from the start node. Every visited node is executed inside
 * runStep, which maps one node visit to one Inngest step.
 */
export async function traverseWorkflow(
  options: TraverseWorkflowOptions,
): Promise<RunRecord> {
  const {
    runId,
    graph,
    input,
    startNodeId,
    decide,
    store,
    runStep,
    maxSteps = 50,
    now = () => new Date().toISOString(),
  } = options;

  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  await store.update(runId, (run) => ({
    ...run,
    status: "running",
    startedAt: run.startedAt ?? now(),
  }));

  const history: DecisionHistoryEntry[] = [];
  let currentId: string | null = startNodeId;
  let visits = 0;

  while (currentId) {
    if (visits >= maxSteps) {
      const message = `Workflow exceeded the maximum of ${maxSteps} node visits (possible loop).`;
      await store.update(runId, (run) => ({
        ...run,
        status: "failed",
        error: { code: "MAX_STEPS_EXCEEDED", message, nodeId: currentId ?? undefined },
        finishedAt: now(),
      }));
      throw new WorkflowRunError("MAX_STEPS_EXCEEDED", message, currentId ?? undefined);
    }

    const node = nodesById.get(currentId);
    if (!node) {
      const message = `Node "${currentId}" was not found in the workflow graph.`;
      await store.update(runId, (run) => ({
        ...run,
        status: "failed",
        error: { code: "NODE_NOT_FOUND", message, nodeId: currentId ?? undefined },
        finishedAt: now(),
      }));
      throw new WorkflowRunError("NODE_NOT_FOUND", message, currentId ?? undefined);
    }

    const nodeId = node.id;
    const visitIndex = visits;
    const stepId = `decide-${nodeId}-${visitIndex}`;
    let outcome: NodeOutcome;

    try {
      outcome = await runStep(stepId, async (): Promise<NodeOutcome> => {
        const startedAt = now();

        await store.update(runId, (run) => {
          const steps = run.steps.slice();
          const previous = steps[visitIndex];
          const attempts =
            (previous?.index === visitIndex ? previous.attempts ?? 1 : 0) + 1;
          const runningStep: StepRecord = {
            index: visitIndex,
            nodeId,
            nodeLabel: node.data.label,
            prompt: node.data.prompt,
            status: "running",
            attempts,
            startedAt,
          };
          steps[visitIndex] = runningStep;
          return {
            ...run,
            status: "running",
            startedAt: run.startedAt ?? startedAt,
            steps,
          };
        });

        let decision: Decision;
        try {
          decision = await decide({
            question: node.data.prompt,
            workflowInput: input,
            history: [...history],
          });
        } catch (error) {
          const message = toErrorMessage(error);
          await store.update(runId, (run) => {
            const steps = run.steps.slice();
            const current = steps[visitIndex];
            if (current) {
              steps[visitIndex] = {
                ...current,
                status: "failed",
                error: message,
                finishedAt: now(),
              };
            }
            return { ...run, steps };
          });
          throw error;
        }

        const edge = pickBranchEdge(graph, nodeId, decision);
        const nextNodeId = edge ? edge.target : null;

        await store.update(runId, (run) => {
          const steps = run.steps.slice();
          const current = steps[visitIndex];
          if (current) {
            steps[visitIndex] = {
              ...current,
              status: "succeeded",
              decision,
              edgeId: edge?.id ?? null,
              nextNodeId,
              finishedAt: now(),
            };
          }
          return { ...run, steps };
        });

        return { decision, edgeId: edge?.id ?? null, nextNodeId };
      });
    } catch (error) {
      const configError = error instanceof DecisionConfigError;
      const message = toErrorMessage(error);
      const code = errorCode(error);
      await store.update(runId, (run) => ({
        ...run,
        status: "failed",
        error: { code, message, nodeId },
        finishedAt: now(),
      }));
      if (configError) {
        throw new NonRetriableError(message);
      }
      throw error;
    }

    history.push({ label: node.data.label, decision: outcome.decision });
    currentId = outcome.nextNodeId;
    visits += 1;
  }

  return store.update(runId, (run) => ({
    ...run,
    status: "completed",
    finishedAt: now(),
  }));
}
