import { beforeEach, describe, expect, it } from "vitest";
import { useWorkflowLibrary } from "@/store/workflow-library";
import { createStarterGraph } from "@/lib/workflow/template";
import type { WorkflowGraph } from "@/lib/workflow/schema";

function customGraph(label: string): WorkflowGraph {
  return {
    startNodeId: "a",
    nodes: [
      {
        id: "a",
        type: "decision",
        position: { x: 0, y: 0 },
        data: { label, prompt: "Is this custom?" },
      },
    ],
    edges: [],
  };
}

beforeEach(() => {
  useWorkflowLibrary.setState({ workflows: [] });
});

describe("workflow library store", () => {
  it("saves a new workflow with an id and timestamps", () => {
    const saved = useWorkflowLibrary.getState().saveWorkflow({
      name: "Custom flow",
      graph: customGraph("Custom"),
    });

    expect(saved.id).toBeTruthy();
    expect(saved.name).toBe("Custom flow");
    expect(saved.createdAt).toBeTruthy();
    expect(saved.updatedAt).toBeTruthy();
    expect(useWorkflowLibrary.getState().getWorkflow(saved.id)).toEqual(saved);
  });

  it("updates an existing workflow in place when an id is supplied", async () => {
    const saved = useWorkflowLibrary.getState().saveWorkflow({
      name: "First",
      graph: createStarterGraph(),
    });
    await new Promise((resolve) => setTimeout(resolve, 5));

    const updated = useWorkflowLibrary.getState().saveWorkflow({
      id: saved.id,
      name: "Renamed",
      graph: customGraph("Renamed"),
    });

    expect(updated.id).toBe(saved.id);
    expect(updated.name).toBe("Renamed");
    expect(updated.createdAt).toBe(saved.createdAt);
    expect(updated.updatedAt >= saved.updatedAt).toBe(true);
    expect(updated.graph.nodes[0].data.label).toBe("Renamed");
    expect(useWorkflowLibrary.getState().workflows).toHaveLength(1);
  });

  it("trims names and falls back to a default for blank names", () => {
    const trimmed = useWorkflowLibrary.getState().saveWorkflow({
      name: "  Padded name  ",
      graph: customGraph("A"),
    });
    expect(trimmed.name).toBe("Padded name");

    const blank = useWorkflowLibrary.getState().saveWorkflow({
      name: "   ",
      graph: customGraph("B"),
    });
    expect(blank.name).toBe("Untitled workflow");
  });

  it("renames and removes workflows", () => {
    const first = useWorkflowLibrary.getState().saveWorkflow({
      name: "First",
      graph: customGraph("A"),
    });
    const second = useWorkflowLibrary.getState().saveWorkflow({
      name: "Second",
      graph: customGraph("B"),
    });

    useWorkflowLibrary.getState().renameWorkflow(first.id, "  Renamed  ");
    expect(useWorkflowLibrary.getState().getWorkflow(first.id)?.name).toBe(
      "Renamed",
    );

    useWorkflowLibrary.getState().removeWorkflow(first.id);
    expect(useWorkflowLibrary.getState().getWorkflow(first.id)).toBeNull();
    expect(useWorkflowLibrary.getState().workflows.map((w) => w.id)).toEqual([
      second.id,
    ]);
  });

  it("keeps saved graphs independent from later mutations", () => {
    const graph = customGraph("Original");
    const saved = useWorkflowLibrary.getState().saveWorkflow({
      name: "Snapshot",
      graph,
    });
    graph.nodes[0].data.label = "Mutated later";

    expect(saved.graph.nodes[0].data.label).toBe("Original");
    expect(useWorkflowLibrary.getState().getWorkflow(saved.id)?.graph.nodes[0].data.label).toBe(
      "Original",
    );
  });
});
