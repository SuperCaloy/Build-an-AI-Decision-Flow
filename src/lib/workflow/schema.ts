import { z } from "zod";

export const BranchSchema = z.enum(["yes", "no"]);
export const DecisionSchema = z.enum(["YES", "NO"]);

export const WorkflowNodeDataSchema = z.object({
  label: z.string(),
  prompt: z.string(),
});

export const MAX_GRAPH_NODES = 100;
export const MAX_GRAPH_EDGES = 200;

export const WorkflowNodeSchema = z.object({
  id: z.string().min(1),
  type: z.literal("decision"),
  position: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
  }),
  data: WorkflowNodeDataSchema,
});

export const WorkflowEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: BranchSchema,
  data: z.object({ branch: BranchSchema }),
});

export const WorkflowGraphSchema = z.object({
  nodes: z.array(WorkflowNodeSchema).max(MAX_GRAPH_NODES, `Maximum ${MAX_GRAPH_NODES} nodes allowed.`),
  edges: z.array(WorkflowEdgeSchema).max(MAX_GRAPH_EDGES, `Maximum ${MAX_GRAPH_EDGES} edges allowed.`),
  startNodeId: z.string(),
});

export type Branch = z.infer<typeof BranchSchema>;
export type Decision = z.infer<typeof DecisionSchema>;
export type WorkflowNodeData = z.infer<typeof WorkflowNodeDataSchema>;
export type WorkflowNode = z.infer<typeof WorkflowNodeSchema>;
export type WorkflowEdge = z.infer<typeof WorkflowEdgeSchema>;
export type WorkflowGraph = z.infer<typeof WorkflowGraphSchema>;

export type WorkflowGraphInput = {
  nodes: unknown[];
  edges: unknown[];
  startNodeId: string | null;
};

/**
 * Convert editor state into the canonical graph shape.
 * Zod strips React Flow runtime fields such as selected, dragging, and measured.
 */
export function toWorkflowGraph(input: WorkflowGraphInput): WorkflowGraph {
  return WorkflowGraphSchema.parse({
    nodes: input.nodes,
    edges: input.edges,
    startNodeId: input.startNodeId ?? "",
  });
}
