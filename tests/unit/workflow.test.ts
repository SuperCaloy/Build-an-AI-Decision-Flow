import { describe, expect, it } from "vitest";
import {
  WorkflowGraphSchema,
  toWorkflowGraph,
  type WorkflowGraph,
} from "@/lib/workflow/schema";
import {
  parseWorkflowExport,
  serializeWorkflow,
} from "@/lib/workflow/export";
import { pickBranchEdge } from "@/lib/workflow/traverse";
import {
  STARTER_TEMPLATE,
  createStarterGraph,
} from "@/lib/workflow/template";
import { validateWorkflowForRun } from "@/lib/workflow/validate";

function validGraph(): WorkflowGraph {
  return createStarterGraph();
}

function errorCodes(graph: WorkflowGraph): string[] {
  return validateWorkflowForRun(graph).errors.map((issue) => issue.code);
}

describe("starter template", () => {
  it("has three nodes and two labelled branches from the triage node", () => {
    expect(STARTER_TEMPLATE.graph.nodes).toHaveLength(3);
    expect(STARTER_TEMPLATE.graph.edges).toHaveLength(2);
    expect(validateWorkflowForRun(STARTER_TEMPLATE.graph).ok).toBe(true);

    const triage = STARTER_TEMPLATE.graph.nodes.find(
      (node) => node.id === STARTER_TEMPLATE.graph.startNodeId,
    );
    expect(triage?.data.prompt).toMatch(/support request/i);

    const edges = STARTER_TEMPLATE.graph.edges.filter(
      (edge) => edge.source === triage?.id,
    );
    expect(edges.map((edge) => edge.data.branch).sort()).toEqual(["no", "yes"]);
  });
});

describe("validateWorkflowForRun", () => {
  it("accepts the starter template with no errors or warnings", () => {
    const result = validateWorkflowForRun(validGraph());
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("rejects an empty graph", () => {
    expect(
      errorCodes({ nodes: [], edges: [], startNodeId: "" }),
    ).toContain("EMPTY_GRAPH");
  });

  it("rejects a missing or unknown start node", () => {
    expect(errorCodes({ ...validGraph(), startNodeId: "" })).toContain(
      "MISSING_START",
    );
    expect(errorCodes({ ...validGraph(), startNodeId: "nope" })).toContain(
      "MISSING_START",
    );
  });

  it("rejects duplicate node ids", () => {
    const graph = validGraph();
    graph.nodes.push({ ...graph.nodes[0], position: { x: 900, y: 0 } });
    expect(errorCodes(graph)).toContain("DUPLICATE_NODE_ID");
  });

  it("rejects an empty label or prompt", () => {
    const emptyLabel = validGraph();
    emptyLabel.nodes[0].data.label = "   ";
    expect(errorCodes(emptyLabel)).toContain("EMPTY_LABEL");

    const emptyPrompt = validGraph();
    emptyPrompt.nodes[0].data.prompt = "";
    expect(errorCodes(emptyPrompt)).toContain("EMPTY_PROMPT");
  });

  it("rejects edges whose source or target does not exist", () => {
    const missingTarget = validGraph();
    missingTarget.edges[0].target = "ghost";
    expect(errorCodes(missingTarget)).toContain("EDGE_NODE_MISSING");

    const missingSource = validGraph();
    missingSource.edges[0].source = "ghost";
    expect(errorCodes(missingSource)).toContain("EDGE_NODE_MISSING");
  });

  it("rejects a branch that does not match the source handle", () => {
    const graph = validGraph();
    graph.edges[0].data.branch = graph.edges[0].data.branch === "yes" ? "no" : "yes";
    expect(errorCodes(graph)).toContain("INVALID_BRANCH");
  });

  it("rejects two outgoing edges on the same branch", () => {
    const graph = validGraph();
    graph.edges.push({
      id: "duplicate-edge",
      source: graph.edges[0].source,
      target: graph.edges[0].target,
      sourceHandle: graph.edges[0].sourceHandle,
      data: { branch: graph.edges[0].data.branch },
    });
    expect(errorCodes(graph)).toContain("DUPLICATE_BRANCH");
  });

  it("warns about unreachable nodes without blocking the run", () => {
    const graph = validGraph();
    graph.nodes.push({
      id: "orphan",
      type: "decision",
      position: { x: 900, y: 400 },
      data: { label: "Orphan", prompt: "Is this reachable?" },
    });
    const result = validateWorkflowForRun(graph);
    expect(result.ok).toBe(true);
    expect(result.warnings.map((issue) => issue.code)).toContain(
      "UNREACHABLE_NODE",
    );
    expect(result.warnings[0].nodeId).toBe("orphan");
  });
});

describe("toWorkflowGraph", () => {
  it("strips React Flow runtime fields and keeps the canonical graph", () => {
    const graph = toWorkflowGraph({
      nodes: [
        {
          ...validGraph().nodes[0],
          selected: true,
          measured: { width: 260, height: 120 },
          dragging: false,
        } as never,
      ],
      edges: [
        {
          ...validGraph().edges[0],
          type: "decision",
          selected: false,
          targetHandle: "in",
        } as never,
      ],
      startNodeId: validGraph().startNodeId,
    });

    expect(JSON.parse(JSON.stringify(graph))).toEqual(
      WorkflowGraphSchema.parse({
        nodes: [validGraph().nodes[0]],
        edges: [validGraph().edges[0]],
        startNodeId: validGraph().startNodeId,
      }),
    );
    expect("selected" in graph.nodes[0]).toBe(false);
    expect("measured" in graph.nodes[0]).toBe(false);
    expect("selected" in graph.edges[0]).toBe(false);
  });
});

describe("pickBranchEdge", () => {
  const graph = validGraph();
  const [yesEdge, noEdge] = [
    graph.edges.find((edge) => edge.data.branch === "yes")!,
    graph.edges.find((edge) => edge.data.branch === "no")!,
  ];

  it("picks only the edge matching the node and branch", () => {
    expect(pickBranchEdge(graph, graph.startNodeId, "YES")?.id).toBe(yesEdge.id);
    expect(pickBranchEdge(graph, graph.startNodeId, "NO")?.id).toBe(noEdge.id);
  });

  it("returns null when the branch has no outgoing edge", () => {
    const leaf = graph.edges.find((edge) => edge.source === yesEdge.target);
    expect(leaf).toBeUndefined();
    expect(pickBranchEdge(graph, yesEdge.target, "YES")).toBeNull();
  });

  it("ignores edges from other nodes", () => {
    expect(pickBranchEdge(graph, "support", "YES")).toBeNull();
  });
});

describe("export and import", () => {
  it("round-trips a workflow export", () => {
    const raw = serializeWorkflow({
      name: STARTER_TEMPLATE.name,
      graph: validGraph(),
    });
    const parsed = parseWorkflowExport(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.version).toBe(1);
      expect(parsed.data.graph).toEqual(validGraph());
    }
  });

  it("rejects malformed JSON with a readable error", () => {
    const parsed = parseWorkflowExport("{not json");
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.join(" ")).toMatch(/JSON/i);
  });

  it("rejects an unsupported version", () => {
    const parsed = parseWorkflowExport(
      JSON.stringify({ version: 2, name: "Old", graph: validGraph() }),
    );
    expect(parsed.ok).toBe(false);
  });

  it("rejects a missing graph", () => {
    const parsed = parseWorkflowExport(
      JSON.stringify({ version: 1, name: "Broken" }),
    );
    expect(parsed.ok).toBe(false);
  });
});
