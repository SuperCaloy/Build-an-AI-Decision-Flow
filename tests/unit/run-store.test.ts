import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileRunStore } from "@/lib/runs/store";
import type { RunRecord } from "@/lib/runs/types";

function makeRun(id: string, createdAt: string): RunRecord {
  return {
    id,
    workflowName: "Support or Sales",
    status: "queued",
    input: "hello",
    startNodeId: "triage",
    steps: [],
    createdAt,
  };
}

let dir: string;
let store: FileRunStore;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "decision-flow-runs-"));
  store = new FileRunStore(dir);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("FileRunStore", () => {
  it("creates, reads, and updates a run", async () => {
    const created = await store.create(makeRun("r1", "2026-01-01T00:00:00.000Z"));
    expect(await store.get("r1")).toEqual(created);

    const updated = await store.update("r1", (run) => ({
      ...run,
      status: "running",
      startedAt: "2026-01-01T00:00:01.000Z",
    }));
    expect(updated.status).toBe("running");
    expect((await store.get("r1"))?.startedAt).toBe("2026-01-01T00:00:01.000Z");
  });

  it("returns null for an unknown run", async () => {
    expect(await store.get("nope")).toBeNull();
  });

  it("lists runs newest first with summaries and respects the limit", async () => {
    await store.create(makeRun("old", "2026-01-01T00:00:00.000Z"));
    await store.create(makeRun("new", "2026-03-01T00:00:00.000Z"));
    await store.create(makeRun("mid", "2026-02-01T00:00:00.000Z"));

    const all = await store.list();
    expect(all.map((run) => run.id)).toEqual(["new", "mid", "old"]);
    expect(all[0]).toMatchObject({
      workflowName: "Support or Sales",
      status: "queued",
      stepCount: 0,
    });

    const limited = await store.list(2);
    expect(limited.map((run) => run.id)).toEqual(["new", "mid"]);
  });

  it("does not crash listing when a run file is corrupt", async () => {
    await store.create(makeRun("good", "2026-01-01T00:00:00.000Z"));
    await writeFile(path.join(dir, "broken.json"), "{not json", "utf8");
    const list = await store.list();
    expect(list.map((run) => run.id)).toEqual(["good"]);
  });

  it("serializes concurrent updates without losing any", async () => {
    await store.create(makeRun("r1", "2026-01-01T00:00:00.000Z"));
    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        store.update("r1", (run) => ({
          ...run,
          input: `${run.input}${String.fromCharCode(97 + index)}`,
        })),
      ),
    );

    const final = (await store.get("r1"))!;
    expect(final.input).toHaveLength("hello".length + 12);
  });

  it("writes atomically and leaves no temporary files behind", async () => {
    await store.create(makeRun("r1", "2026-01-01T00:00:00.000Z"));
    await store.update("r1", (run) => ({ ...run, status: "completed" }));
    const files = await readdir(dir);
    expect(files).toEqual(["r1.json"]);
  });

  it("throws a clear error when updating a missing run", async () => {
    await expect(
      store.update("missing", (run) => run),
    ).rejects.toThrow(/not found/i);
  });
});
