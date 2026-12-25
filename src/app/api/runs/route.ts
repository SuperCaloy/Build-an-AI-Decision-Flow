import { NextResponse } from "next/server";
import { getRunStore } from "@/lib/runs/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseLimit(raw: string | null): number {
  if (!raw) return 25;
  const value = Number(raw);
  if (!Number.isFinite(value)) return 25;
  return Math.min(Math.max(Math.trunc(value), 1), 100);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));
  const runs = await getRunStore().list(limit);
  return NextResponse.json({ runs });
}
