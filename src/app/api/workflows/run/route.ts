import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { inngest } from "@/lib/inngest/client";
import { WORKFLOW_RUN_REQUESTED_EVENT } from "@/lib/inngest/functions";
import { prepareRunRequest } from "@/lib/runs/request";
import { getRunStore } from "@/lib/runs/store";
import type { RunRecord } from "@/lib/runs/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        errors: [
          {
            code: "INVALID_JSON",
            message: "Request body must be valid JSON.",
          },
        ],
      },
      { status: 400 },
    );
  }

  const prepared = prepareRunRequest(body);
  if (!prepared.ok) {
    return NextResponse.json({ errors: prepared.errors }, { status: 400 });
  }
  const runRequest = prepared.value;

  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  if (provider === "openai" && !process.env.OPENAI_API_KEY?.trim()) {
    return NextResponse.json(
      {
        errors: [
          {
            code: "AI_CONFIG",
            message:
              "OPENAI_API_KEY is missing. Add it to .env.local, or set AI_PROVIDER=mock for an offline demo.",
          },
        ],
      },
      { status: 503 },
    );
  }

  const store = getRunStore();
  const runId = randomUUID();
  const run: RunRecord = {
    id: runId,
    workflowId: runRequest.workflowId,
    workflowName: runRequest.workflowName,
    status: "queued",
    input: runRequest.input,
    startNodeId: runRequest.startNodeId,
    retryOf: runRequest.retryOf,
    steps: [],
    createdAt: new Date().toISOString(),
  };
  await store.create(run);

  try {
    await inngest.send({
      id: `run-${runId}`,
      name: WORKFLOW_RUN_REQUESTED_EVENT,
      data: {
        runId,
        graph: runRequest.graph,
        input: runRequest.input,
        startNodeId: runRequest.startNodeId,
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown error";
    const message = `Could not reach the Inngest dev server. Start it with "npm run inngest:dev" and try again. (${reason})`;
    await store.update(runId, (current) => ({
      ...current,
      status: "failed",
      error: { code: "ENQUEUE_FAILED", message },
      finishedAt: new Date().toISOString(),
    }));
    return NextResponse.json(
      { errors: [{ code: "ENQUEUE_FAILED", message }] },
      { status: 502 },
    );
  }

  return NextResponse.json(
    { runId, warnings: runRequest.warnings },
    { status: 202 },
  );
}
