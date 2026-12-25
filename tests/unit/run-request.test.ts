import { describe, expect, it } from "vitest";
import { createStarterGraph } from "@/lib/workflow/template";
import {
  createRetryPayload,
  prepareRunRequest,
} from "@/lib/runs/request";
import type { RunRecord } from "@/lib/runs/types";

function baseBody(overrides: Record<string, unknown> = {}) {
  return {
    workflowName: "Support or Sales",
    graph: createStarterGraph(),
    input: "I need help with my invoice.",
    ...overrides,
  };
}

describe("prepareRunRequest", () => {
  it("accepts a valid request and defaults startNodeId to the graph start", () => {
    const result = prepareRunRequest(baseBody());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.workflowName).toBe("Support or Sales");
      expect(result.value.input).toBe("I need help with my invoice.");
      expect(result.value.startNodeId).toBe("triage");
      expect(result.value.graph.startNodeId).toBe("triage");
      expect(result.value.warnings).toEqual([]);
    }
  });

  it("uses an explicit startNodeId for retries and writes it into the graph", () => {
    const result = prepareRunRequest(
      baseBody({ startNodeId: "support", retryOf: "run-1" }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.startNodeId).toBe("support");
      expect(result.value.graph.startNodeId).toBe("support");
      expect(result.value.retryOf).toBe("run-1");
    }
  });

  it("rejects a non-object body", () => {
    const result = prepareRunRequest("nope");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rejects an empty input", () => {
    const result = prepareRunRequest(baseBody({ input: "   " }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((issue) => /input/i.test(issue.message))).toBe(
        true,
      );
    }
  });

  it("rejects a graph with a missing prompt", () => {
    const graph = createStarterGraph();
    graph.nodes[0].data.prompt = "";
    const result = prepareRunRequest(baseBody({ graph }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((issue) => issue.code)).toContain("EMPTY_PROMPT");
      expect(result.errors[0].nodeId).toBe("triage");
    }
  });

  it("rejects a missing start node", () => {
    const result = prepareRunRequest(baseBody({ startNodeId: "ghost" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((issue) => issue.code)).toContain("MISSING_START");
    }
  });

  it("rejects an empty graph", () => {
    const result = prepareRunRequest(
      baseBody({ graph: { nodes: [], edges: [], startNodeId: "" } }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((issue) => issue.code)).toContain("EMPTY_GRAPH");
    }
  });

  it("rejects a malformed graph shape", () => {
    const result = prepareRunRequest(
      baseBody({ graph: { nodes: "bad", edges: [], startNodeId: "triage" } }),
    );
    expect(result.ok).toBe(false);
  });

  it("returns unreachable node warnings without blocking the run", () => {
    const graph = createStarterGraph();
    graph.nodes.push({
      id: "orphan",
      type: "decision",
      position: { x: 0, y: 0 },
      data: { label: "Orphan", prompt: "Is this reachable?" },
    });
    const result = prepareRunRequest(baseBody({ graph }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.warnings.map((issue) => issue.code)).toContain(
        "UNREACHABLE_NODE",
      );
    }
  });

  it("rejects a duplicate branch", () => {
    const graph = createStarterGraph();
    graph.edges.push({
      id: "extra-yes",
      source: "triage",
      target: "sales",
      sourceHandle: "yes",
      data: { branch: "yes" },
    });
    const result = prepareRunRequest(baseBody({ graph }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((issue) => issue.code)).toContain(
        "DUPLICATE_BRANCH",
      );
    }
  });
});

describe("createRetryPayload", () => {
  const graph = createStarterGraph();
  const failedRun: RunRecord = {
    id: "run-failed",
    workflowId: "wf-1",
    workflowName: "Support or Sales",
    status: "failed",
    input: "My account is locked.",
    startNodeId: "triage",
    steps: [],
    error: { code: "NODE_ERROR", message: "Rate limit", nodeId: "support" },
    createdAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:03.000Z",
  };

  it("starts a linked run at the failed node with the original input", () => {
    expect(createRetryPayload(failedRun, graph)).toEqual({
      workflowId: "wf-1",
      workflowName: "Support or Sales",
      graph,
      input: "My account is locked.",
      startNodeId: "support",
      retryOf: "run-failed",
    });
  });

  it("returns null when the run did not fail or has no failed node", () => {
    expect(createRetryPayload({ ...failedRun, status: "completed" }, graph)).toBeNull();
    expect(
      createRetryPayload({ ...failedRun, error: { code: "X", message: "No node" } }, graph),
    ).toBeNull();
  });

  it("returns null when the failed node no longer exists in the graph", () => {
    const withoutSupport = {
      ...graph,
      nodes: graph.nodes.filter((node) => node.id !== "support"),
      edges: graph.edges.filter(
        (edge) => edge.source !== "support" && edge.target !== "support",
      ),
    };
    expect(createRetryPayload(failedRun, withoutSupport)).toBeNull();
  });
});
