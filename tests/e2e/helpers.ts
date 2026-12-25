import { readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { createStarterGraph } from "../../src/lib/workflow/template";
import type { RunRecord } from "../../src/lib/runs/types";

export const STUB_URL = "http://127.0.0.1:4010";

/**
 * Remove every persisted run so a test that asserts on history starts from an
 * empty list. The app's file store reads the directory on every request, so
 * deleting the files is enough. Only call this while no run is in flight.
 */
export function clearRuns(): void {
  const dir = resolve(__dirname, "..", "..", ".data", "e2e-runs");
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (name.endsWith(".json") || name.endsWith(".tmp")) {
      rmSync(resolve(dir, name), { force: true });
    }
  }
}

export type StubQueueItem = {
  reply?: string;
  raw?: string;
  status?: number;
  message?: string;
  delayMs?: number;
};

export type StubRequestRecord = {
  at: string;
  model: string | null;
  instructions: string | null;
  input: string | null;
  maxOutputTokens: number | null;
  reply?: string;
  failedWith?: number;
};

export async function resetStub(
  request: APIRequestContext,
  options: {
    queue?: StubQueueItem[];
    defaultReply?: string;
    delayMs?: number;
  } = {},
): Promise<void> {
  const response = await request.post(`${STUB_URL}/__control`, {
    data: { reset: true, ...options },
  });
  expect(response.ok()).toBeTruthy();
}

export async function stubRequests(
  request: APIRequestContext,
): Promise<StubRequestRecord[]> {
  const response = await request.get(`${STUB_URL}/__requests`);
  expect(response.ok()).toBeTruthy();
  const payload = (await response.json()) as {
    requests: StubRequestRecord[];
  };
  return payload.requests;
}

export async function waitForStubRequests(
  request: APIRequestContext,
  count: number,
  timeoutMs = 100_000,
): Promise<StubRequestRecord[]> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const requests = await stubRequests(request);
    if (requests.length >= count) return requests;
    if (Date.now() > deadline) {
      throw new Error(
        `Timed out waiting for ${count} model calls; saw ${requests.length}.`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** Open the app and wait until the starter template has rendered. */
export async function openApp(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("decision-node-triage")).toBeVisible();
}

export async function getRunStatus(page: Page) {
  return page.getByTestId("run-status");
}

export async function fillRunInput(page: Page, input: string): Promise<void> {
  await page.getByTestId("run-input").fill(input);
}

export async function startRunFromPanel(page: Page): Promise<void> {
  await page.getByTestId("run-workflow").click();
}

/**
 * Drag a React Flow handle onto another handle with real pointer movement so
 * the connection goes through the library's own drag handling.
 */
export async function connectHandles(
  page: Page,
  source: { nodeId: string; handleId: "yes" | "no" },
  target: { nodeId: string; handleId: string },
): Promise<void> {
  const sourceHandle = page.locator(
    `.react-flow__handle[data-nodeid="${source.nodeId}"][data-handleid="${source.handleId}"]`,
  );
  const targetHandle = page.locator(
    `.react-flow__handle[data-nodeid="${target.nodeId}"][data-handleid="${target.handleId}"]`,
  );
  await expect(sourceHandle).toBeVisible();
  await expect(targetHandle).toBeVisible();

  const from = await sourceHandle.boundingBox();
  const to = await targetHandle.boundingBox();
  if (!from || !to) throw new Error("Could not measure connection handles.");

  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 6, startY + 3, { steps: 3 });
  await page.mouse.move((startX + endX) / 2, (startY + endY) / 2, {
    steps: 10,
  });
  await page.mouse.move(endX, endY, { steps: 10 });
  await page.waitForTimeout(120);
  await page.mouse.up();
}

/** Start a run through the API and wait until it reaches a terminal status. */
export async function runStarterGraphViaApi(
  request: APIRequestContext,
  input: string,
  workflowName = "Support or Sales",
): Promise<RunRecord> {
  const started = await request.post("/api/workflows/run", {
    data: {
      workflowName,
      graph: createStarterGraph(),
      input,
    },
  });
  expect(started.status()).toBe(202);
  const { runId } = (await started.json()) as { runId: string };

  const deadline = Date.now() + 30_000;
  for (;;) {
    const response = await request.get(`/api/runs/${runId}`);
    expect(response.ok()).toBeTruthy();
    const payload = (await response.json()) as { run: RunRecord };
    if (
      payload.run.status === "completed" ||
      payload.run.status === "failed"
    ) {
      return payload.run;
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Run ${runId} did not finish; last status ${payload.run.status}.`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}
