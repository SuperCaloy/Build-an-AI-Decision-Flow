"use client";

import type { Edge, Node } from "@xyflow/react";
import {
  EdgeChangeset,
  NodeChangeset,
  applyEdgeChanges,
  applyNodeChanges,
} from "@xyflow/system";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { Branch, WorkflowGraph } from "@/lib/workflow/schema";
import { STARTER_TEMPLATE, createStarterGraph } from "@/lib/workflow/template";

export const EDITOR_STORAGE_KEY = "wf-editor-v1";

export type DecisionNodeData = {
  label: string;
  prompt: string;
  [key: string]: unknown;
};

export type DecisionFlowNode = Node<DecisionNodeData, "decision">;
export type DecisionFlowEdge = Edge<{ branch: Branch; [key: string]: unknown }>;

export type ConnectInput = {
  source: string | null;
  target: string | null;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

/**
 * React Flow v13 delivers changes as a Changeset object. Tests and manual
 * callers may pass the raw change array that the Changeset wraps.
 */
type RawNodeChanges = NonNullable<
  ConstructorParameters<typeof NodeChangeset<DecisionFlowNode>>[0]
>;
type RawEdgeChanges = NonNullable<
  ConstructorParameters<typeof EdgeChangeset<DecisionFlowEdge>>[0]
>;

export type NodeChangesInput =
  | NodeChangeset<DecisionFlowNode>
  | RawNodeChanges;
export type EdgeChangesInput =
  | EdgeChangeset<DecisionFlowEdge>
  | RawEdgeChanges;

export type EditorState = {
  workflowId?: string;
  name: string;
  nodes: DecisionFlowNode[];
  edges: DecisionFlowEdge[];
  startNodeId: string | null;
  selectedNodeId: string | null;
  addNode: (position?: { x: number; y: number }) => string;
  updateNode: (id: string, patch: Partial<Pick<DecisionNodeData, "label" | "prompt">>) => void;
  removeNode: (id: string) => void;
  setStartNode: (id: string) => void;
  setSelectedNode: (id: string | null) => void;
  setName: (name: string) => void;
  onNodesChange: (changes: NodeChangesInput) => void;
  onEdgesChange: (changes: EdgeChangesInput) => void;
  onConnect: (connection: ConnectInput) => void;
  loadWorkflow: (id: string | undefined, name: string, graph: WorkflowGraph) => void;
  resetToTemplate: () => void;
};

type EditorPersistedState = Pick<
  EditorState,
  "workflowId" | "name" | "nodes" | "edges" | "startNodeId"
>;

const memoryStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function getStorage(): StateStorage {
  if (typeof window === "undefined") return memoryStorage;
  return window.localStorage;
}

function cloneNodes(nodes: WorkflowGraph["nodes"]): DecisionFlowNode[] {
  return nodes.map((node) => ({
    ...node,
    data: { ...node.data },
    position: { ...node.position },
  })) as DecisionFlowNode[];
}

function cloneEdges(edges: WorkflowGraph["edges"]): DecisionFlowEdge[] {
  return edges.map((edge) => ({
    ...edge,
    data: { ...edge.data },
  })) as DecisionFlowEdge[];
}

function templateState() {
  return {
    workflowId: undefined,
    name: STARTER_TEMPLATE.name,
    nodes: cloneNodes(STARTER_TEMPLATE.graph.nodes),
    edges: cloneEdges(STARTER_TEMPLATE.graph.edges),
    startNodeId: STARTER_TEMPLATE.graph.startNodeId as string | null,
    selectedNodeId: null,
  };
}

function nextNodeIdentity(nodes: DecisionFlowNode[]): { id: string; label: string } {
  const ids = new Set(nodes.map((node) => node.id));
  let index = nodes.length + 1;
  while (ids.has(`decision-${index}`)) index += 1;
  return { id: `decision-${index}`, label: `Decision ${index}` };
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set, get) => ({
      ...templateState(),

      addNode: (position) => {
        const { nodes } = get();
        const { id, label } = nextNodeIdentity(nodes);
        const offset = (nodes.length % 5) * 36;
        const node: DecisionFlowNode = {
          id,
          type: "decision",
          position: position ?? { x: 140 + offset, y: 140 + offset },
          data: { label, prompt: "" },
        };
        set({ nodes: [...nodes, node], selectedNodeId: id });
        return id;
      },

      updateNode: (id, patch) => {
        set({
          nodes: get().nodes.map((node) =>
            node.id === id
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    ...(patch.label !== undefined ? { label: patch.label } : {}),
                    ...(patch.prompt !== undefined ? { prompt: patch.prompt } : {}),
                  },
                }
              : node,
          ),
        });
      },

      removeNode: (id) => {
        const { nodes, edges, startNodeId, selectedNodeId } = get();
        set({
          nodes: nodes.filter((node) => node.id !== id),
          edges: edges.filter((edge) => edge.source !== id && edge.target !== id),
          startNodeId: startNodeId === id ? null : startNodeId,
          selectedNodeId: selectedNodeId === id ? null : selectedNodeId,
        });
      },

      setStartNode: (id) => {
        if (!get().nodes.some((node) => node.id === id)) return;
        set({ startNodeId: id });
      },

      setSelectedNode: (id) => {
        if (id !== null && !get().nodes.some((node) => node.id === id)) {
          set({ selectedNodeId: null });
          return;
        }
        set({ selectedNodeId: id });
      },

      setName: (name) => {
        set({ name: name.trim() });
      },

      onNodesChange: (incoming) => {
        const state = get();
        const changeset = Array.isArray(incoming)
          ? new NodeChangeset(incoming)
          : incoming;
        const previousIds = state.nodes.map((node) => node.id);
        const nodes = applyNodeChanges(
          state.nodes,
          changeset,
        ) as DecisionFlowNode[];
        const remainingIds = new Set(nodes.map((node) => node.id));
        const removedIds = new Set(
          previousIds.filter((id) => !remainingIds.has(id)),
        );
        if (removedIds.size === 0) {
          set({ nodes });
          return;
        }
        set({
          nodes,
          edges: state.edges.filter(
            (edge) => !removedIds.has(edge.source) && !removedIds.has(edge.target),
          ),
          startNodeId:
            state.startNodeId && removedIds.has(state.startNodeId)
              ? null
              : state.startNodeId,
          selectedNodeId:
            state.selectedNodeId && removedIds.has(state.selectedNodeId)
              ? null
              : state.selectedNodeId,
        });
      },

      onEdgesChange: (incoming) => {
        const changeset = Array.isArray(incoming)
          ? new EdgeChangeset(incoming)
          : incoming;
        const edges = applyEdgeChanges(
          get().edges,
          changeset,
        ) as DecisionFlowEdge[];
        set({ edges });
      },

      onConnect: (connection) => {
        const { source, target, sourceHandle, targetHandle } = connection;
        if (!source || !target) return;
        if (sourceHandle !== "yes" && sourceHandle !== "no") return;
        const { nodes, edges } = get();
        const nodeIds = new Set(nodes.map((node) => node.id));
        if (!nodeIds.has(source) || !nodeIds.has(target)) return;

        const branch: Branch = sourceHandle;
        const id = `edge-${source}-${branch}`;
        const nextEdge: DecisionFlowEdge = {
          id,
          source,
          target,
          sourceHandle: branch,
          targetHandle: targetHandle ?? undefined,
          data: { branch },
        };
        set({
          edges: [
            ...edges.filter(
              (edge) => !(edge.source === source && edge.sourceHandle === branch),
            ),
            nextEdge,
          ],
        });
      },

      loadWorkflow: (id, name, graph) => {
        set({
          workflowId: id,
          name: name.trim() || "Untitled workflow",
          nodes: cloneNodes(graph.nodes),
          edges: cloneEdges(graph.edges),
          startNodeId: graph.startNodeId || null,
          selectedNodeId: null,
        });
      },

      resetToTemplate: () => {
        set(templateState());
      },
    }),
    {
      name: EDITOR_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage<EditorPersistedState>(getStorage),
      partialize: (state): EditorPersistedState => ({
        workflowId: state.workflowId,
        name: state.name,
        nodes: state.nodes,
        edges: state.edges,
        startNodeId: state.startNodeId,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<EditorPersistedState> | undefined;
        if (!saved || !Array.isArray(saved.nodes) || !Array.isArray(saved.edges)) {
          return current;
        }
        return {
          ...current,
          workflowId: saved.workflowId,
          name: typeof saved.name === "string" ? saved.name : current.name,
          nodes: saved.nodes,
          edges: saved.edges,
          startNodeId:
            typeof saved.startNodeId === "string" ? saved.startNodeId : null,
          selectedNodeId: null,
        };
      },
    },
  ),
);

/** Convert the current editor state into the canonical graph shape. */
export function selectEditorGraph(state: EditorState): WorkflowGraph {
  return {
    nodes: state.nodes.map((node) => ({
      id: node.id,
      type: "decision" as const,
      position: { x: node.position.x, y: node.position.y },
      data: { label: node.data.label, prompt: node.data.prompt },
    })),
    edges: state.edges
      .filter(
        (edge) =>
          edge.sourceHandle === "yes" || edge.sourceHandle === "no",
      )
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle as Branch,
        data: { branch: edge.sourceHandle as Branch },
      })),
    startNodeId: state.startNodeId ?? "",
  };
}

/** Read the canonical graph without hooking into React. */
export function getEditorGraph(): WorkflowGraph {
  return selectEditorGraph(useEditorStore.getState());
}

export { createStarterGraph };
