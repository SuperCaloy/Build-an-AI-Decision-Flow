import type { WorkflowGraph } from "./schema";

export type ValidationCode =
  | "EMPTY_GRAPH"
  | "MISSING_START"
  | "DUPLICATE_NODE_ID"
  | "EMPTY_LABEL"
  | "EMPTY_PROMPT"
  | "EDGE_NODE_MISSING"
  | "INVALID_BRANCH"
  | "DUPLICATE_BRANCH"
  | "UNREACHABLE_NODE";

export type ValidationIssue = {
  code: ValidationCode;
  message: string;
  nodeId?: string;
  edgeId?: string;
};

export type ValidationResult = {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
};

/**
 * Validate the business rules that must hold before a workflow can run.
 * Shape validation is handled separately by WorkflowGraphSchema.
 */
export function validateWorkflowForRun(
  graph: WorkflowGraph,
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (graph.nodes.length === 0) {
    errors.push({
      code: "EMPTY_GRAPH",
      message: "Add at least one decision node before running the workflow.",
    });
    return { ok: false, errors, warnings };
  }

  const nodeIds = new Set<string>();
  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      errors.push({
        code: "DUPLICATE_NODE_ID",
        message: `Two nodes share the id "${node.id}".`,
        nodeId: node.id,
      });
    }
    nodeIds.add(node.id);

    if (!node.data.label.trim()) {
      errors.push({
        code: "EMPTY_LABEL",
        message: `Node "${node.id}" needs a label.`,
        nodeId: node.id,
      });
    }

    if (!node.data.prompt.trim()) {
      errors.push({
        code: "EMPTY_PROMPT",
        message: `Node "${node.data.label || node.id}" needs a decision question.`,
        nodeId: node.id,
      });
    }
  }

  if (!graph.startNodeId || !nodeIds.has(graph.startNodeId)) {
    errors.push({
      code: "MISSING_START",
      message:
        "Choose a start node. Select a node and use \"Set as start node\".",
    });
  }

  const branchKeys = new Set<string>();
  for (const edge of graph.edges) {
    const sourceExists = nodeIds.has(edge.source);
    const targetExists = nodeIds.has(edge.target);
    if (!sourceExists || !targetExists) {
      errors.push({
        code: "EDGE_NODE_MISSING",
        message: `Edge "${edge.id}" points to a node that does not exist.`,
        edgeId: edge.id,
      });
      continue;
    }

    const branch = edge.data?.branch;
    const validBranch =
      (edge.sourceHandle === "yes" || edge.sourceHandle === "no") &&
      branch === edge.sourceHandle;
    if (!validBranch) {
      errors.push({
        code: "INVALID_BRANCH",
        message: `Edge "${edge.id}" must be a YES or NO branch that matches its handle.`,
        edgeId: edge.id,
      });
      continue;
    }

    const key = `${edge.source}:${branch}`;
    if (branchKeys.has(key)) {
      errors.push({
        code: "DUPLICATE_BRANCH",
        message: `Node "${edge.source}" has more than one outgoing ${branch.toUpperCase()} edge.`,
        edgeId: edge.id,
        nodeId: edge.source,
      });
    }
    branchKeys.add(key);
  }

  // Unreachable nodes are allowed. Surface them as a non-blocking warning.
  if (graph.startNodeId && nodeIds.has(graph.startNodeId)) {
    const visited = new Set<string>([graph.startNodeId]);
    const queue = [graph.startNodeId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const edge of graph.edges) {
        if (edge.source === current && !visited.has(edge.target)) {
          visited.add(edge.target);
          queue.push(edge.target);
        }
      }
    }
    for (const node of graph.nodes) {
      if (!visited.has(node.id) && nodeIds.has(node.id)) {
        warnings.push({
          code: "UNREACHABLE_NODE",
          message: `Node "${node.data.label || node.id}" is not reachable from the start node.`,
          nodeId: node.id,
        });
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
