import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GET as getRunById } from "@/app/api/runs/[runId]/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { HARDENING_FINDINGS, SEO_CHECKLIST } from "@/lib/hardening/report";
import { prepareRunRequest } from "@/lib/runs/request";
import { FileRunStore, isValidRunId } from "@/lib/runs/store";
import { buildSiteMetadata, resolveSiteUrl } from "@/lib/seo/metadata";
import {
  MAX_GRAPH_EDGES,
  MAX_GRAPH_NODES,
  WorkflowGraphSchema,
} from "@/lib/workflow/schema";
import { createStarterGraph } from "@/lib/workflow/template";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "decision-flow-hardening-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
  delete process.env.RUN_STORE_DIR;
});

describe("isValidRunId", () => {
  it("accepts UUIDs and ids up to 128 safe characters", () => {
    expect(isValidRunId("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidRunId("run_123-abc")).toBe(true);
    expect(isValidRunId("a".repeat(128))).toBe(true);
  });

  it("rejects empty, traversal, invalid chars, and oversized ids", () => {
    expect(isValidRunId("")).toBe(false);
    expect(isValidRunId("../secret")).toBe(false);
    expect(isValidRunId("run/123")).toBe(false);
    expect(isValidRunId("run with space")).toBe(false);
    expect(isValidRunId("a".repeat(129))).toBe(false);
  });
});

describe("FileRunStore corrupt JSON handling", () => {
  it("returns null instead of throwing on corrupt JSON files", async () => {
    const dir = await makeTempDir();
    const store = new FileRunStore(dir);
    await writeFile(path.join(dir, "corrupt-1.json"), "{not valid json", "utf8");
    await expect(store.get("corrupt-1")).resolves.toBeNull();
  });

  it("returns null when JSON is missing required run record fields", async () => {
    const dir = await makeTempDir();
    const store = new FileRunStore(dir);
    await writeFile(
      path.join(dir, "partial-1.json"),
      JSON.stringify({ hello: "world" }),
      "utf8",
    );
    await expect(store.get("partial-1")).resolves.toBeNull();
  });

  it("returns 404 for oversized runId on GET /api/runs/[runId]", async () => {
    const dir = await makeTempDir();
    process.env.RUN_STORE_DIR = dir;
    const response = await getRunById(
      new Request("http://localhost:3000/api/runs/oversized"),
      { params: Promise.resolve({ runId: "a".repeat(129) }) },
    );
    expect(response.status).toBe(404);
  });
});

describe("workflow graph and request edge-case bounds", () => {
  it("rejects non-finite node coordinates", () => {
    const graph = createStarterGraph();
    graph.nodes[0].position = { x: Number.POSITIVE_INFINITY, y: 0 };
    expect(WorkflowGraphSchema.safeParse(graph).success).toBe(false);

    graph.nodes[0].position = { x: Number.NaN, y: 0 };
    expect(WorkflowGraphSchema.safeParse(graph).success).toBe(false);
  });

  it("rejects graphs exceeding node or edge caps", () => {
    const tooManyNodes = Array.from({ length: MAX_GRAPH_NODES + 1 }, (_, i) => ({
      id: `n-${i}`,
      type: "decision" as const,
      position: { x: i * 10, y: 0 },
      data: { label: `Node ${i}`, prompt: "Is it valid?" },
    }));
    expect(
      WorkflowGraphSchema.safeParse({
        nodes: tooManyNodes,
        edges: [],
        startNodeId: "n-0",
      }).success,
    ).toBe(false);

    const twoNodes = tooManyNodes.slice(0, 2);
    const tooManyEdges = Array.from({ length: MAX_GRAPH_EDGES + 1 }, (_, i) => ({
      id: `e-${i}`,
      source: "n-0",
      target: "n-1",
      sourceHandle: "yes" as const,
      data: { branch: "yes" as const },
    }));
    expect(
      WorkflowGraphSchema.safeParse({
        nodes: twoNodes,
        edges: tooManyEdges,
        startNodeId: "n-0",
      }).success,
    ).toBe(false);
  });

  it("rejects empty, whitespace, and oversized run inputs", () => {
    const graph = createStarterGraph();
    expect(prepareRunRequest({}).ok).toBe(false);
    expect(
      prepareRunRequest({
        workflowName: "Demo",
        graph,
        input: "   \n\t  ",
      }).ok,
    ).toBe(false);
    expect(
      prepareRunRequest({
        workflowName: "Demo",
        graph,
        input: "x".repeat(8001),
      }).ok,
    ).toBe(false);
  });
});

describe("SEO metadata, robots, and sitemap", () => {
  it("falls back to localhost when NEXT_PUBLIC_SITE_URL is invalid", () => {
    expect(resolveSiteUrl("not-a-url")).toBe("http://localhost:3000");
    expect(resolveSiteUrl("https://decisionflow.example.com/")).toBe(
      "https://decisionflow.example.com",
    );
  });

  it("builds metadata with title, description, openGraph, twitter, and robots", () => {
    const meta = buildSiteMetadata("https://decisionflow.example.com");
    expect(meta.title).toBeTruthy();
    expect(meta.description).toBeTruthy();
    expect(meta.openGraph?.title).toBeTruthy();
    expect(meta.openGraph?.description).toBeTruthy();
    expect(meta.openGraph?.images).toBeTruthy();
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
    expect(meta.robots).toMatchObject({ index: true, follow: true });
  });

  it("serves robots rules and sitemap entries", () => {
    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toContain("/sitemap.xml");
    expect(robotsConfig.rules).toMatchObject({ allow: "/", disallow: "/api/" });

    const sitemapEntries = sitemap();
    const urls = sitemapEntries.map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/hardening"))).toBe(true);
  });
});

describe("hardening report data", () => {
  it("separates fixed findings from known limitations honestly", () => {
    const fixed = HARDENING_FINDINGS.filter((item) => item.status === "fixed");
    const known = HARDENING_FINDINGS.filter(
      (item) => item.status === "known-limitation",
    );
    expect(fixed.length).toBeGreaterThanOrEqual(4);
    expect(known.length).toBeGreaterThanOrEqual(4);
    expect(SEO_CHECKLIST.length).toBeGreaterThanOrEqual(4);
  });
});
