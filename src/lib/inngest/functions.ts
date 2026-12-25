import { NonRetriableError } from "inngest";
import { z } from "zod";
import { decide } from "@/lib/ai/decide";
import { getRunStore } from "@/lib/runs/store";
import { WorkflowGraphSchema } from "@/lib/workflow/schema";
import { traverseWorkflow, type StepRunner } from "@/lib/workflow/traverse";
import { inngest } from "./client";

export const WORKFLOW_RUN_REQUESTED_EVENT = "workflow/run.requested";

export const RunRequestedDataSchema = z.object({
  runId: z.string().min(1),
  graph: WorkflowGraphSchema,
  input: z.string(),
  startNodeId: z.string().min(1),
});

export type RunRequestedData = z.infer<typeof RunRequestedDataSchema>;

/**
 * One Inngest function runs a whole workflow. Every visited node becomes one
 * `step.run` call with a deterministic id (`decide-<nodeId>-<visitIndex>`),
 * so Inngest can retry a single failed node without replaying finished ones.
 */
export const runWorkflow = inngest.createFunction(
  {
    id: "run-workflow",
    name: "Run AI decision workflow",
    retries: 2,
    triggers: [{ event: WORKFLOW_RUN_REQUESTED_EVENT }],
  },
  async ({ event, step }) => {
    const parsed = RunRequestedDataSchema.safeParse(event.data);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) =>
          issue.path.length > 0
            ? `${issue.path.join(".")}: ${issue.message}`
            : issue.message,
        )
        .join("; ");
      throw new NonRetriableError(
        `Invalid ${WORKFLOW_RUN_REQUESTED_EVENT} payload: ${details}`,
      );
    }

    const { runId, graph, input, startNodeId } = parsed.data;
    // step.run returns a Jsonify-wrapped value; the traversal only consumes
    // plain serializable outcomes, so narrow it back to the runner contract.
    const runStep: StepRunner = async (id, fn) =>
      (await step.run(id, fn)) as unknown as Awaited<ReturnType<typeof fn>>;

    const run = await traverseWorkflow({
      runId,
      graph,
      input,
      startNodeId,
      store: getRunStore(),
      runStep,
      decide: (context) => decide(context),
    });

    return {
      runId: run.id,
      status: run.status,
      steps: run.steps.map((item) => ({
        nodeId: item.nodeId,
        decision: item.decision ?? null,
      })),
    };
  },
);

export const inngestFunctions = [runWorkflow];
