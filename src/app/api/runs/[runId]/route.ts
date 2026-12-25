import { NextResponse } from "next/server";
import { getRunStore } from "@/lib/runs/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_RUN_ID = /^[A-Za-z0-9_-]+$/;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const { runId } = await params;
  if (!VALID_RUN_ID.test(runId)) {
    return NextResponse.json({ error: "Run not found." }, { status: 404 });
  }

  const run = await getRunStore().get(runId);
  if (!run) {
    return NextResponse.json({ error: "Run not found." }, { status: 404 });
  }

  return NextResponse.json({ run });
}
