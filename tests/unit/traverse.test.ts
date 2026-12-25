import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DecisionConfigError } from "@/lib/ai/decide";
import { FileRunStore } from "@/lib/runs/store";
import type { RunRecord } from "@/lib/runs/types";
import type { Decision, WorkflowGraph } from "@/lib/workflow/schema";
import {
  WorkflowRunError,
  traverseWorkflow,
  type StepRunner,
} from "@/lib/workflow/traverse";

function node(id: string, label: string) {
  return {
    id,
    type: "decision" as const,
    position: { x: 0, y: 0 },
    data: { label, prompt: `Question for ${label}?` },
  };
}

function edge(source: string, branch: "yes" | "no", target: string) {
  return {
    id: `edge-${source}-${branch}`,
    source,
    target,
    sourceHandle: branch,
    data: { branch },
  };
}

// a -> YES -> b -> NO -> c -> (no edges)
const graph: WorkflowGraph = {
  startNodeId: "a",
  nodes: [node("a", "A"), node("b", "B"), node("c", "C")],
  edges: [edge("a", "yes", "b"), edge("a", "no", "c"), edge("b", "no", "c")],
};

function queuedDecider(answers: Decision[]) {
  const calls: string[] = [];
  const decide = async (context: { question: string }) => {
    calls.push(context.question);
    const next = answers.shift();
    if (!next) throw new Error("decider ran out of answers");
    return next;
  };
  return { decide, calls };
}

const directStep: StepRunner = async (_id, fn) => fn();

let dir: string;
let store: FileRunStore;
let counter = 0;

async function seedRun(overrides: Partial<RunRecord> = {}): Promise<RunRecord> {
  counter += 1;
  const createdAt = new Date(Date.UTC(2026, 0, 1, 0, 0, counter)).toISOString();
  return store.create({
    id: `run-${counter}`,
    workflowName: "Test workflow",
    status: "queued",
    input: "The customer needs help.",
    startNodeId: "a",
    steps: [],
    createdAt,
    ...overrides,
  });
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "decision-flow-store-"));
  store = new FileRunStore(dir);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function run(options: {
  startNodeId?: string;
  input?: string;
  answers: Decision[];
  decide?: Parameters<typeof traverseWorkflow>[0]["decide"];
  runStep?: StepRunner;
  maxSteps?: number;
  graph?: WorkflowGraph;
}) {
  const run = await seedRun({ startNodeId: options.startNodeId ?? "a" });
  const { decide, calls } = queuedDecider(options.answers);
  const stepIds: string[] = [];
  const runStep: StepRunner =
    options.runStep ??
    (async (id, fn) => {
      stepIds.push(id);
      return fn();
    });
  const outcome = await traverseWorkflow({
    runId: run.id,
    graph: options.graph ?? graph,
    input: options.input ?? run.input,
    startNodeId: run.startNodeId,
    decide: options.decide ?? decide,
    store,
    runStep,
    maxSteps: options.maxSteps,
  });
  return { runId: run.id, outcome, decideCalls: calls, stepIds };
}

describe("traverseWorkflow", () => {
  it("follows the YES edge, then the NO edge, recording steps in order", async () => {
    const { runId, outcome, stepIds, decideCalls } = await run({
      answers: ["YES", "NO", "NO"],
    });

    expect(outcome.status).toBe("completed");
    expect(outcome.steps.map((step) => step.nodeId)).toEqual(["a", "b", "c"]);
    expect(outcome.steps.map((step) => step.decision)).toEqual([
      "YES",
      "NO",
      "NO",
    ]);
    expect(outcome.steps.map((step) => step.index)).toEqual([0, 1, 2]);
    expect(outcome.steps.map((step) => step.status)).toEqual([
      "succeeded",
      "succeeded",
      "succeeded",
    ]);
    expect(outcome.steps[0].nextNodeId).toBe("b");
    expect(outcome.steps[0].edgeId).toBe("edge-a-yes");
    expect(outcome.steps[1].nextNodeId).toBe("c");
    expect(outcome.steps[1].edgeId).toBe("edge-b-no");
    expect(outcome.steps[2].nextNodeId).toBeNull();
    expect(stepIds).toEqual(["decide-a-0", "decide-b-1", "decide-c-2"]);
    expect(decideCalls).toHaveLength(3);
    expect(outcome.finishedAt).toBeTruthy();
    expect(await store.get(runId)).toEqual(outcome);
  });

  it("follows the NO edge directly to the alternative branch", async () => {
    const alternative: WorkflowGraph = {
      startNodeId: "a",
      nodes: [node("a", "A"), node("b", "B"), node("c", "C")],
      edges: [edge("a", "yes", "b"), edge("a", "no", "c")],
    };
    const { outcome } = await run({
      answers: ["NO", "YES"],
      graph: alternative,
    });

    expect(outcome.status).toBe("completed");
    expect(outcome.steps.map((step) => step.nodeId)).toEqual(["a", "c"]);
    expect(outcome.steps[0].decision).toBe("NO");
    expect(outcome.steps[0].edgeId).toBe("edge-a-no");
    expect(outcome.steps[1].nextNodeId).toBeNull();
  });

  it("completes when the chosen branch has no outgoing edge", async () => {
    const single: WorkflowGraph = { startNodeId: "a", nodes: [node("a", "A")], edges: [] };
    const { outcome, decideCalls } = await run({
      answers: ["YES"],
      graph: single,
    });

    expect(outcome.status).toBe("completed");
    expect(outcome.steps).toHaveLength(1);
    expect(outcome.steps[0].nextNodeId).toBeNull();
    expect(outcome.steps[0].edgeId).toBeNull();
    expect(decideCalls).toHaveLength(1);
  });

  it("loops until MAX_STEPS and then fails with MAX_STEPS_EXCEEDED", async () => {
    const loop: WorkflowGraph = {
      startNodeId: "a",
      nodes: [node("a", "A")],
      edges: [edge("a", "yes", "a")],
    };

    await expect(
      run({ answers: ["YES", "YES", "YES"], graph: loop, maxSteps: 3 }),
    ).rejects.toMatchObject({ code: "MAX_STEPS_EXCEEDED" });

    const stored = (await store.list())[0];
    const failed = (await store.get(stored.id))!;
    expect(failed.status).toBe("failed");
    expect(failed.error?.code).toBe("MAX_STEPS_EXCEEDED");
    expect(failed.steps).toHaveLength(3);
  });

  it("gives each visit a unique step id", async () => {
    const loop: WorkflowGraph = {
      startNodeId: "a",
      nodes: [node("a", "A")],
      edges: [edge("a", "yes", "a")],
    };
    const seen: string[] = [];
    const runStep: StepRunner = async (id, fn) => {
      seen.push(id);
      return fn();
    };

    await expect(
      run({ answers: ["YES", "YES"], graph: loop, runStep, maxSteps: 2 }),
    ).rejects.toBeInstanceOf(WorkflowRunError);
    expect(seen).toEqual(["decide-a-0", "decide-a-1"]);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("records a failed step and failed run when the decision call throws", async () => {
    const run = await seedRun();
    const boom = new Error("LLM is unavailable");
    const failing = async () => {
      throw boom;
    };

    await expect(
      traverseWorkflow({
        runId: run.id,
        graph,
        input: run.input,
        startNodeId: "a",
        decide: failing,
        store,
        runStep: directStep,
      }),
    ).rejects.toBe(boom);

    const stored = (await store.get(run.id))!;
    expect(stored.status).toBe("failed");
    expect(stored.error).toMatchObject({ nodeId: "a" });
    expect(stored.error?.message).toContain("LLM is unavailable");
    expect(stored.steps[0]).toMatchObject({
      nodeId: "a",
      status: "failed",
    });
    expect(stored.steps[0].error).toContain("LLM is unavailable");
  });

  it("marks configuration failures with the AI_CONFIG code", async () => {
    await expect(
      run({
        answers: [],
        decide: async () => {
          throw new DecisionConfigError("OPENAI_API_KEY is missing");
        },
      }),
    ).rejects.toThrow(/OPENAI_API_KEY/);

    const failed = await store.get((await store.list())[0].id);
    expect(failed?.status).toBe("failed");
    expect(failed?.error?.code).toBe("AI_CONFIG");
    expect(failed?.steps[0].status).toBe("failed");
  });

  it("counts attempts when the same step is retried and then succeeds", async () => {
    let failedOnce = false;
    const decide = async (): Promise<Decision> => {
      if (!failedOnce) {
        failedOnce = true;
        throw new Error("temporary rate limit");
      }
      return "YES";
    };
    const retryingStep: StepRunner = async (id, fn) => {
      try {
        return await fn();
      } catch (error) {
        if (id === "decide-a-0") return fn();
        throw error;
      }
    };

    const { outcome } = await run({
      answers: [],
      decide,
      runStep: retryingStep,
      graph: { startNodeId: "a", nodes: [node("a", "A")], edges: [] },
    });

    expect(outcome.status).toBe("completed");
    expect(outcome.steps[0]).toMatchObject({
      status: "succeeded",
      decision: "YES",
      attempts: 2,
    });
  });

  it("fails the run when an edge points at a missing node", async () => {
    const broken = {
      startNodeId: "a",
      nodes: [node("a", "A")],
      edges: [edge("a", "yes", "missing")],
    } as WorkflowGraph;

    await expect(run({ answers: ["YES"], graph: broken })).rejects.toThrow(
      /missing/i,
    );
    const failed = await store.get((await store.list())[0].id);
    expect(failed?.status).toBe("failed");
    expect(failed?.error?.code).toBe("NODE_NOT_FOUND");
  });
});
