import { z } from "zod";
import { WorkflowGraphSchema, toWorkflowGraph, type WorkflowGraph } from "./schema";

export const WORKFLOW_EXPORT_VERSION = 1;

export const WorkflowExportSchema = z.object({
  version: z.literal(WORKFLOW_EXPORT_VERSION),
  name: z.string().min(1, "Workflow name is required"),
  graph: WorkflowGraphSchema,
});

export type WorkflowExport = z.infer<typeof WorkflowExportSchema>;

export type ParseExportResult =
  | { ok: true; data: WorkflowExport }
  | { ok: false; errors: string[] };

export function serializeWorkflow(input: {
  name: string;
  graph: WorkflowGraph;
}): string {
  const data: WorkflowExport = {
    version: WORKFLOW_EXPORT_VERSION,
    name: input.name.trim() || "Untitled workflow",
    graph: toWorkflowGraph(input.graph),
  };
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function parseWorkflowExport(raw: string): ParseExportResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown parse error";
    return { ok: false, errors: [`Invalid JSON: ${reason}`] };
  }

  const parsed = WorkflowExportSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => {
        const location = issue.path.length > 0 ? issue.path.join(".") : "file";
        return `${location}: ${issue.message}`;
      }),
    };
  }

  return { ok: true, data: parsed.data };
}
