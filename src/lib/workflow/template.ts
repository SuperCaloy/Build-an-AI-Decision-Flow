import { WorkflowGraphSchema, type WorkflowGraph } from "./schema";

export const STARTER_TEMPLATE_NAME = "Support or Sales";

export function createStarterGraph(): WorkflowGraph {
  return WorkflowGraphSchema.parse({
    startNodeId: "triage",
    nodes: [
      {
        id: "triage",
        type: "decision",
        position: { x: 60, y: 170 },
        data: {
          label: "Triage",
          prompt: "Is this a support request?",
        },
      },
      {
        id: "support",
        type: "decision",
        position: { x: 430, y: 20 },
        data: {
          label: "Support",
          prompt:
            "Does this customer need help with an existing product or account?",
        },
      },
      {
        id: "sales",
        type: "decision",
        position: { x: 430, y: 320 },
        data: {
          label: "Sales",
          prompt: "Is this customer asking about pricing, plans, or a demo?",
        },
      },
    ],
    edges: [
      {
        id: "edge-triage-yes",
        source: "triage",
        target: "support",
        sourceHandle: "yes",
        data: { branch: "yes" },
      },
      {
        id: "edge-triage-no",
        source: "triage",
        target: "sales",
        sourceHandle: "no",
        data: { branch: "no" },
      },
    ],
  });
}

export const STARTER_TEMPLATE = {
  name: STARTER_TEMPLATE_NAME,
  graph: createStarterGraph(),
};
