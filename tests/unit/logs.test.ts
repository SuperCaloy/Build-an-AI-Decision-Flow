import { describe, expect, it } from "vitest";
import { deriveLogs, deriveVisualState } from "@/lib/runs/logs";
import type { RunRecord, StepRecord } from "@/lib/runs/types";

function step(overrides: Partial<StepRecord>): StepRecord {
  return {
    index: 0,
    nodeId: "triage",
    nodeLabel: "Triage",
    prompt: "Is this a support request?",
    status: "succeeded",
    decision: "YES",
    nextNodeId: "support",
    edgeId: "edge-triage-yes",
    startedAt: "2026-01-01T00:00:01.000Z",
    finishedAt: "2026-01-01T00:00:02.000Z",
    ...overrides,
  };
}

function makeRun(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    id: "r1",
    workflowName: "Support or Sales",
    status: "completed",
    input: "I need help with my invoice",
    startNodeId: "triage",
    createdAt: "2026-01-01T00:00:00.000Z",
    startedAt: "2026-01-01T00:00:00.500Z",
    finishedAt: "2026-01-01T00:00:05.000Z",
    steps: [
      step({}),
      step({
        index: 1,
        nodeId: "support",
        nodeLabel: "Support",
        prompt: "Is this urgent?",
        decision: "NO",
        nextNodeId: null,
        edgeId: null,
        startedAt: "2026-01-01T00:00:03.000Z",
        finishedAt: "2026-01-01T00:00:04.000Z",
      }),
    ],
    ...overrides,
  };
}

describe("deriveLogs", () => {
  it("returns no lines without a run", () => {
    expect(deriveLogs(null)).toEqual([]);
  });

  it("lists queued start, each step, decisions, and completion in order", () => {
    const lines = deriveLogs(makeRun());
    const messages = lines.map((line) => line.message);

    expect(lines[0].level).toBe("info");
    expect(messages[0]).toMatch(/queued/i);
    expect(messages.some((message) => /Triage/.test(message) && /support request/i.test(message))).toBe(true);
    expect(messages.some((message) => /Decision: YES/.test(message))).toBe(true);
    expect(messages.some((message) => /Decision: NO/.test(message))).toBe(true);
    expect(messages.some((message) => /no NO edge/i.test(message))).toBe(true);
    expect(lines.at(-1)?.level).toBe("success");
    expect(lines.at(-1)?.message).toMatch(/completed/i);
    expect(lines.at(-1)?.at).toBe("2026-01-01T00:00:05.000Z");
  });

  it("includes an error line for a failed step and failed run", () => {
    const failed = makeRun({
      status: "failed",
      error: { code: "NODE_ERROR", message: "Rate limit", nodeId: "support" },
      steps: [
        step({}),
        step({
          index: 1,
          nodeId: "support",
          nodeLabel: "Support",
          status: "failed",
          decision: undefined,
          nextNodeId: undefined,
          edgeId: undefined,
          error: "Rate limit",
        }),
      ],
    });

    const lines = deriveLogs(failed);
    expect(lines.some((line) => line.level === "error" && /Rate limit/.test(line.message))).toBe(true);
    expect(lines.at(-1)).toMatchObject({ level: "error" });
    expect(lines.at(-1)?.message).toMatch(/failed/i);
  });

  it("includes a running line for a step in progress", () => {
    const running = makeRun({
      status: "running",
      finishedAt: undefined,
      steps: [
        step({
          status: "running",
          decision: undefined,
          nextNodeId: undefined,
          edgeId: undefined,
          finishedAt: undefined,
        }),
      ],
    });
    const lines = deriveLogs(running);
    expect(lines.some((line) => line.message.includes("Triage") && /asking|running|executing/i.test(line.message))).toBe(true);
  });
});

describe("deriveVisualState", () => {
  it("derives node statuses and traversed edges from a completed run", () => {
    const state = deriveVisualState(makeRun());
    expect(state.nodeStatus).toEqual({ triage: "yes", support: "no" });
    expect(Array.from(state.traversedEdgeIds)).toEqual(["edge-triage-yes"]);
    expect(state.activeEdgeId).toBeNull();
    expect(state.failedNodeId).toBeNull();
  });

  it("marks the running node and the edge leading into it while a run is active", () => {
    const running = makeRun({
      status: "running",
      finishedAt: undefined,
      steps: [
        step({}),
        step({
          index: 1,
          nodeId: "support",
          nodeLabel: "Support",
          status: "running",
          decision: undefined,
          nextNodeId: undefined,
          edgeId: undefined,
          finishedAt: undefined,
        }),
      ],
    });
    const state = deriveVisualState(running);
    expect(state.nodeStatus).toEqual({ triage: "yes", support: "running" });
    expect(state.activeEdgeId).toBe("edge-triage-yes");
  });

  it("marks a failed node and keeps earlier traversed edges", () => {
    const failed = makeRun({
      status: "failed",
      error: { code: "NODE_ERROR", message: "boom", nodeId: "support" },
      steps: [
        step({}),
        step({
          index: 1,
          nodeId: "support",
          nodeLabel: "Support",
          status: "failed",
          decision: undefined,
          nextNodeId: undefined,
          edgeId: undefined,
          error: "boom",
        }),
      ],
    });
    const state = deriveVisualState(failed);
    expect(state.nodeStatus.support).toBe("failed");
    expect(state.failedNodeId).toBe("support");
    expect(state.activeEdgeId).toBeNull();
  });

  it("returns an empty state without a run", () => {
    expect(deriveVisualState(null)).toEqual({
      nodeStatus: {},
      traversedEdgeIds: [],
      activeEdgeId: null,
      failedNodeId: null,
    });
  });
});
