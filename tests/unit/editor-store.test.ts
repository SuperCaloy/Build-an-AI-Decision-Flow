import { beforeEach, describe, expect, it } from "vitest";
import { useEditorStore } from "@/store/editor-store";
import { STARTER_TEMPLATE, createStarterGraph } from "@/lib/workflow/template";
import type { WorkflowGraph } from "@/lib/workflow/schema";

function reset() {
  useEditorStore.getState().resetToTemplate();
}

function graphOf(): WorkflowGraph {
  const state = useEditorStore.getState();
  return {
    nodes: state.nodes as unknown as WorkflowGraph["nodes"],
    edges: state.edges as unknown as WorkflowGraph["edges"],
    startNodeId: state.startNodeId ?? "",
  };
}

beforeEach(() => {
  reset();
});

describe("editor store", () => {
  it("starts from the starter template", () => {
    const state = useEditorStore.getState();
    expect(state.name).toBe(STARTER_TEMPLATE.name);
    expect(state.nodes).toHaveLength(3);
    expect(state.edges).toHaveLength(2);
    expect(state.startNodeId).toBe("triage");
    expect(state.nodes.find((node) => node.id === "triage")?.data.prompt).toMatch(
      /support request/i,
    );
  });

  it("adds a decision node with a unique id and empty prompt", () => {
    const first = useEditorStore.getState().addNode({ x: 100, y: 100 });
    const second = useEditorStore.getState().addNode({ x: 200, y: 200 });
    const state = useEditorStore.getState();

    expect(first).not.toBe(second);
    expect(state.nodes).toHaveLength(5);
    const added = state.nodes.find((node) => node.id === first)!;
    expect(added.type).toBe("decision");
    expect(added.position).toEqual({ x: 100, y: 100 });
    expect(added.data.label).toBeTruthy();
    expect(added.data.prompt).toBe("");
    expect(new Set(state.nodes.map((node) => node.id)).size).toBe(state.nodes.length);
  });

  it("updates only the requested node fields", () => {
    useEditorStore.getState().updateNode("triage", { prompt: "Is it urgent?" });
    const triage = useEditorStore.getState().nodes.find((n) => n.id === "triage")!;
    expect(triage.data.prompt).toBe("Is it urgent?");
    expect(triage.data.label).toBe("Triage");
    expect(triage.position).toEqual({ x: 60, y: 170 });
  });

  it("sets the start node only for an existing node", () => {
    useEditorStore.getState().setStartNode("support");
    expect(useEditorStore.getState().startNodeId).toBe("support");

    useEditorStore.getState().setStartNode("ghost");
    expect(useEditorStore.getState().startNodeId).toBe("support");
  });

  it("removes a node together with its edges and clears the start node when needed", () => {
    useEditorStore.getState().removeNode("triage");
    const state = useEditorStore.getState();
    expect(state.nodes.map((node) => node.id)).toEqual(["support", "sales"]);
    expect(state.edges).toHaveLength(0);
    expect(state.startNodeId).toBeNull();

    useEditorStore.getState().resetToTemplate();
    useEditorStore.getState().removeNode("support");
    expect(useEditorStore.getState().edges.map((edge) => edge.id)).toEqual([
      "edge-triage-no",
    ]);
    expect(useEditorStore.getState().startNodeId).toBe("triage");
  });

  it("connects a branch edge with canonical id and data", () => {
    const salesId = useEditorStore
      .getState()
      .addNode({ x: 800, y: 200 });
    useEditorStore.getState().updateNode(salesId, {
      label: "Enterprise",
      prompt: "Is this an enterprise lead?",
    });

    useEditorStore.getState().onConnect({
      source: "support",
      target: salesId,
      sourceHandle: "yes",
      targetHandle: "in",
    });

    const edge = useEditorStore
      .getState()
      .edges.find((candidate) => candidate.id === `edge-support-yes`);
    expect(edge).toBeDefined();
    expect(edge?.source).toBe("support");
    expect(edge?.target).toBe(salesId);
    expect(edge?.sourceHandle).toBe("yes");
    expect(edge?.data).toEqual({ branch: "yes" });
  });

  it("replaces an existing edge on the same branch instead of duplicating it", () => {
    useEditorStore.getState().onConnect({
      source: "triage",
      target: "sales",
      sourceHandle: "yes",
      targetHandle: "in",
    });

    const state = useEditorStore.getState();
    const triageYes = state.edges.filter(
      (edge) => edge.source === "triage" && edge.sourceHandle === "yes",
    );
    expect(triageYes).toHaveLength(1);
    expect(triageYes[0].target).toBe("sales");
    expect(state.edges).toHaveLength(2);

    useEditorStore.getState().onConnect({
      source: "triage",
      target: "sales",
      sourceHandle: "no",
      targetHandle: "in",
    });
    expect(useEditorStore.getState().edges).toHaveLength(2);
  });

  it("ignores connections with a missing or unknown handle", () => {
    const before = useEditorStore.getState().edges.length;
    useEditorStore.getState().onConnect({
      source: "support",
      target: "sales",
      sourceHandle: "maybe",
      targetHandle: "in",
    });
    useEditorStore.getState().onConnect({
      source: "support",
      target: null,
      sourceHandle: "yes",
      targetHandle: "in",
    });
    useEditorStore.getState().onConnect({
      source: null,
      target: "sales",
      sourceHandle: "yes",
      targetHandle: "in",
    });
    expect(useEditorStore.getState().edges).toHaveLength(before);
  });

  it("applies React Flow node and edge changes", () => {
    useEditorStore.getState().onNodesChange([
      { id: "triage", type: "position", position: { x: 300, y: 250 } },
      { id: "triage", type: "select", selected: true },
    ]);
    const triage = useEditorStore.getState().nodes.find((n) => n.id === "triage")!;
    expect(triage.position).toEqual({ x: 300, y: 250 });
    expect(triage.selected).toBe(true);

    useEditorStore.getState().onEdgesChange([
      { id: "edge-triage-no", type: "remove" },
    ]);
    expect(useEditorStore.getState().edges.map((edge) => edge.id)).toEqual([
      "edge-triage-yes",
    ]);
  });

  it("loads a workflow and resets it back to the template", () => {
    const custom: WorkflowGraph = {
      startNodeId: "only",
      nodes: [
        {
          id: "only",
          type: "decision",
          position: { x: 10, y: 20 },
          data: { label: "Only", prompt: "Is this the only node?" },
        },
      ],
      edges: [],
    };

    useEditorStore.getState().loadWorkflow("wf-1", "Only flow", custom);
    let state = useEditorStore.getState();
    expect(state.workflowId).toBe("wf-1");
    expect(state.name).toBe("Only flow");
    expect(graphOf()).toEqual(custom);
    expect(state.selectedNodeId).toBeNull();

    useEditorStore.getState().resetToTemplate();
    state = useEditorStore.getState();
    expect(state.workflowId).toBeUndefined();
    expect(state.name).toBe(STARTER_TEMPLATE.name);
    expect(graphOf()).toEqual(createStarterGraph());
  });

  it("tracks the selected node id and clears it when the node disappears", () => {
    useEditorStore.getState().setSelectedNode("support");
    expect(useEditorStore.getState().selectedNodeId).toBe("support");

    useEditorStore.getState().removeNode("support");
    expect(useEditorStore.getState().selectedNodeId).toBeNull();
  });

  it("renames the workflow", () => {
    useEditorStore.getState().setName("  Support triage  ");
    expect(useEditorStore.getState().name).toBe("Support triage");
  });
});
