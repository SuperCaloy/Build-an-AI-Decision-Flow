"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import {
  toWorkflowGraph,
  type WorkflowGraph,
} from "@/lib/workflow/schema";

export const LIBRARY_STORAGE_KEY = "wf-library-v1";

export type SavedWorkflow = {
  id: string;
  name: string;
  graph: WorkflowGraph;
  createdAt: string;
  updatedAt: string;
};

export type SaveWorkflowInput = {
  id?: string;
  name: string;
  graph: WorkflowGraph;
};

export type WorkflowLibraryState = {
  workflows: SavedWorkflow[];
  saveWorkflow: (input: SaveWorkflowInput) => SavedWorkflow;
  removeWorkflow: (id: string) => void;
  renameWorkflow: (id: string, name: string) => void;
  getWorkflow: (id: string) => SavedWorkflow | null;
};

const memoryStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function getStorage(): StateStorage {
  if (typeof window === "undefined") return memoryStorage;
  return window.localStorage;
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `wf-${crypto.randomUUID()}`;
  }
  return `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanName(name: string): string {
  return name.trim() || "Untitled workflow";
}

export const useWorkflowLibrary = create<WorkflowLibraryState>()(
  persist(
    (set, get) => ({
      workflows: [],

      saveWorkflow: (input) => {
        const now = new Date().toISOString();
        const name = cleanName(input.name);
        const graph = toWorkflowGraph(input.graph);
        const existing = input.id
          ? get().workflows.find((workflow) => workflow.id === input.id)
          : undefined;

        if (existing) {
          const updated: SavedWorkflow = {
            ...existing,
            name,
            graph,
            updatedAt: now,
          };
          set({
            workflows: get().workflows.map((workflow) =>
              workflow.id === existing.id ? updated : workflow,
            ),
          });
          return updated;
        }

        const saved: SavedWorkflow = {
          id: input.id ?? createId(),
          name,
          graph,
          createdAt: now,
          updatedAt: now,
        };
        set({ workflows: [...get().workflows, saved] });
        return saved;
      },

      removeWorkflow: (id) => {
        set({
          workflows: get().workflows.filter((workflow) => workflow.id !== id),
        });
      },

      renameWorkflow: (id, name) => {
        const cleaned = cleanName(name);
        set({
          workflows: get().workflows.map((workflow) =>
            workflow.id === id
              ? { ...workflow, name: cleaned, updatedAt: new Date().toISOString() }
              : workflow,
          ),
        });
      },

      getWorkflow: (id) =>
        get().workflows.find((workflow) => workflow.id === id) ?? null,
    }),
    {
      name: LIBRARY_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage<Pick<WorkflowLibraryState, "workflows">>(
        getStorage,
      ),
      partialize: (state) => ({ workflows: state.workflows }),
      merge: (persisted, current) => {
        const saved = persisted as
          | Partial<Pick<WorkflowLibraryState, "workflows">>
          | undefined;
        if (!saved || !Array.isArray(saved.workflows)) return current;
        return { ...current, workflows: saved.workflows };
      },
    },
  ),
);
