import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  toRunSummary,
  type RunRecord,
  type RunStore,
  type RunSummary,
} from "./types";

export const MAX_RUN_ID_LENGTH = 128;
const VALID_RUN_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function isValidRunId(id: string): boolean {
  return id.length <= MAX_RUN_ID_LENGTH && VALID_RUN_ID.test(id);
}

function isRunRecordLike(value: unknown): value is RunRecord {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<RunRecord>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.createdAt === "string" &&
    Array.isArray(candidate.steps)
  );
}

export class FileRunStore implements RunStore {
  private readonly dir: string;
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(dir: string) {
    this.dir = dir;
  }

  private fileFor(id: string): string {
    if (!isValidRunId(id)) {
      throw new Error(`Invalid run id: "${id}"`);
    }
    return path.join(this.dir, `${id}.json`);
  }

  private async ensureDir(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
  }

  private async write(run: RunRecord): Promise<void> {
    await this.ensureDir();
    const file = this.fileFor(run.id);
    const temp = `${file}.${randomUUID()}.tmp`;
    await writeFile(temp, `${JSON.stringify(run, null, 2)}\n`, "utf8");
    try {
      await rename(temp, file);
    } catch (error) {
      await unlink(temp).catch(() => undefined);
      throw error;
    }
  }

  async create(run: RunRecord): Promise<RunRecord> {
    await this.write(run);
    return run;
  }

  async get(id: string): Promise<RunRecord | null> {
    if (!isValidRunId(id)) return null;
    try {
      const raw = await readFile(this.fileFor(id), "utf8");
      const parsed: unknown = JSON.parse(raw);
      return isRunRecordLike(parsed) ? parsed : null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      if (error instanceof SyntaxError) return null;
      throw error;
    }
  }

  async update(
    id: string,
    updater: (run: RunRecord) => RunRecord,
  ): Promise<RunRecord> {
    const previous = this.queues.get(id) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(async () => {
        const current = await this.get(id);
        if (!current) throw new Error(`Run "${id}" not found`);
        const updated = updater(current);
        await this.write(updated);
        return updated;
      });

    this.queues.set(id, next);
    try {
      return await next;
    } finally {
      if (this.queues.get(id) === next) this.queues.delete(id);
    }
  }

  async list(limit?: number): Promise<RunSummary[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }

    const runs: RunRecord[] = [];
    await Promise.all(
      names
        .filter((name) => name.endsWith(".json"))
        .map(async (name) => {
          try {
            const raw = await readFile(path.join(this.dir, name), "utf8");
            const parsed = JSON.parse(raw) as RunRecord;
            if (
              parsed &&
              typeof parsed.id === "string" &&
              typeof parsed.createdAt === "string" &&
              Array.isArray(parsed.steps)
            ) {
              runs.push(parsed);
            }
          } catch {
            // A corrupt file must not break the whole history list.
          }
        }),
    );

    runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const summaries = runs.map(toRunSummary);
    return typeof limit === "number" && limit >= 0
      ? summaries.slice(0, limit)
      : summaries;
  }
}

export function resolveRunStoreDir(): string {
  return (
    process.env.RUN_STORE_DIR?.trim() ||
    path.join(process.cwd(), ".data", "runs")
  );
}

type RunStoreGlobal = typeof globalThis & {
  __decisionFlowRunStore?: { dir: string; store: FileRunStore };
};

/** Shared store instance so dev hot reloads and route bundles reuse one queue. */
export function getRunStore(): FileRunStore {
  const dir = resolveRunStoreDir();
  const globalStore = globalThis as RunStoreGlobal;
  if (!globalStore.__decisionFlowRunStore || globalStore.__decisionFlowRunStore.dir !== dir) {
    globalStore.__decisionFlowRunStore = { dir, store: new FileRunStore(dir) };
  }
  return globalStore.__decisionFlowRunStore.store;
}
