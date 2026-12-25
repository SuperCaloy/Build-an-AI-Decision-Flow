import { expect, test } from "@playwright/test";
import {
  clearRuns,
  fillRunInput,
  openApp,
  resetStub,
  startRunFromPanel,
  stubRequests,
  waitForStubRequests,
} from "./helpers";

test.describe("Running a workflow", () => {
  test("streams node states, animates the active edge, logs each step, and completes", async ({
    page,
    request,
  }) => {
    await resetStub(request, {
      queue: [
        { reply: "YES", delayMs: 1800 },
        { reply: "YES", delayMs: 3000 },
      ],
      defaultReply: "NO",
    });

    await openApp(page);
    await fillRunInput(page, "I need a refund for a broken product");
    await startRunFromPanel(page);

    const runStatus = page.getByTestId("run-status");
    await expect(runStatus).toHaveAttribute("data-status", "running", {
      timeout: 20_000,
    });

    // First step: Triage is asking the model.
    const triage = page.getByTestId("decision-node-triage");
    const support = page.getByTestId("decision-node-support");
    const sales = page.getByTestId("decision-node-sales");
    await expect(triage).toHaveAttribute("data-status", "running", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("node-status-triage")).toContainText(
      "Asking AI",
    );

    // Second step: Triage decided YES and Support is now asking the model.
    // While Support runs, the YES edge from Triage is the active edge.
    await expect(support).toHaveAttribute("data-status", "running", {
      timeout: 20_000,
    });
    await expect(triage).toHaveAttribute("data-status", "yes");
    await expect(page.getByTestId("node-status-triage")).toHaveText("YES");
    await expect(page.getByTestId("node-status-support")).toContainText(
      "Asking AI",
    );
    await expect(sales).toHaveAttribute("data-status", "idle");
    await expect(runStatus).toHaveAttribute("data-status", "running");

    const yesEdge = page.getByTestId("edge-edge-triage-yes");
    const noEdge = page.getByTestId("edge-edge-triage-no");
    await expect(yesEdge).toHaveAttribute("data-active", "true");
    await expect(yesEdge).toHaveAttribute("data-traversed", "true");
    await expect(page.getByTestId("edge-label-edge-triage-yes")).toHaveAttribute(
      "data-active",
      "true",
    );
    await expect(noEdge).toHaveAttribute("data-active", "false");
    await expect(noEdge).toHaveAttribute("data-traversed", "false");

    // Support answers YES, has no YES edge, and the run ends.
    await expect(runStatus).toHaveAttribute("data-status", "completed", {
      timeout: 30_000,
    });
    await expect(triage).toHaveAttribute("data-status", "yes");
    await expect(support).toHaveAttribute("data-status", "yes");
    await expect(sales).toHaveAttribute("data-status", "idle");
    await expect(yesEdge).toHaveAttribute("data-active", "false");
    await expect(yesEdge).toHaveAttribute("data-traversed", "true");
    await expect(noEdge).toHaveAttribute("data-traversed", "false");

    const step0 = page.getByTestId("step-0");
    const step1 = page.getByTestId("step-1");
    await expect(step0).toHaveAttribute("data-status", "succeeded");
    await expect(step1).toHaveAttribute("data-status", "succeeded");
    await expect(step0).toContainText("Triage");
    await expect(step0).toContainText("YES");
    await expect(step1).toContainText("Support");
    await expect(step1).toContainText("YES");

    // "Open logs" jumps to the logs tab with the full ordered transcript.
    await page.getByTestId("open-logs").click();
    await expect(page.getByTestId("panel-logs")).toBeVisible();
    const lines = page.getByTestId("log-line");
    await expect(lines).toHaveCount(7);
    await expect(lines.nth(0)).toContainText(
      'Run queued for workflow "Support or Sales".',
    );
    await expect(lines.nth(1)).toContainText(
      'Run started at node "triage".',
    );
    await expect(lines.nth(2)).toContainText(
      "Step 1 [Triage] asked: Is this a support request?",
    );
    await expect(lines.nth(3)).toContainText(
      "Step 1 [Triage]: Decision: YES, following the YES edge.",
    );
    await expect(lines.nth(4)).toContainText(
      "Step 2 [Support] asked: Does this customer need help with an existing product or account?",
    );
    await expect(lines.nth(5)).toContainText(
      "Step 2 [Support]: Decision: YES, no YES edge connected, ending the run.",
    );
    await expect(lines.nth(6)).toContainText("Run completed.");

    // The model was called once per visited node through the OpenAI SDK.
    const requests = await stubRequests(request);
    expect(requests).toHaveLength(2);
    for (const call of requests) {
      expect(call.model).toBe("mock-model");
      expect(call.maxOutputTokens).toBe(16);
      expect(call.instructions).toContain("YES or NO");
      expect(call.failedWith).toBeUndefined();
    }
    expect(requests[0].input).toContain("I need a refund for a broken product");
    expect(requests[0].input).toContain("Is this a support request?");
    expect(requests[0].input).toContain("Previous decisions:\nNone yet.");
    expect(requests[0].reply).toBe("YES");
    expect(requests[1].input).toContain(
      "Does this customer need help with an existing product or account?",
    );
    expect(requests[1].input).toContain("Previous decisions:\n1. Triage: YES");
    expect(requests[1].reply).toBe("YES");
  });

  test("repairs a reply that is not exactly YES or NO", async ({
    page,
    request,
  }) => {
    await resetStub(request, {
      queue: [{ raw: "Maybe" }, { reply: "NO" }],
      defaultReply: "NO",
    });

    await openApp(page);
    await fillRunInput(page, "Tell me about pricing");
    await startRunFromPanel(page);

    await expect(page.getByTestId("run-status")).toHaveAttribute(
      "data-status",
      "completed",
      { timeout: 30_000 },
    );
    // Triage answered NO after the repair call and moved to Sales, which also
    // answered NO and ended the run.
    await expect(page.getByTestId("decision-node-triage")).toHaveAttribute(
      "data-status",
      "no",
    );
    await expect(page.getByTestId("decision-node-sales")).toHaveAttribute(
      "data-status",
      "no",
    );
    await expect(page.getByTestId("decision-node-support")).toHaveAttribute(
      "data-status",
      "idle",
    );
    await expect(page.getByTestId("edge-edge-triage-no")).toHaveAttribute(
      "data-traversed",
      "true",
    );

    const requests = await stubRequests(request);
    expect(requests).toHaveLength(3);
    expect(requests[0].reply).toBe("Maybe");
    expect(requests[1].input).toContain(
      'Your previous reply was: "Maybe"',
    );
    expect(requests[1].input).toContain(
      "Reply with exactly YES or NO and nothing else.",
    );
    expect(requests[1].reply).toBe("NO");
    expect(requests[2].input).toContain(
      "Is this customer asking about pricing, plans, or a demo?",
    );
    expect(requests[2].input).toContain("Previous decisions:\n1. Triage: NO");
  });

  test("fails after retries and retries the run from the failed node", async ({
    page,
    request,
  }) => {
    // Inngest's default exponential backoff between attempts 1, 2, and 3 can
    // take ~3 minutes total in dev mode, so give this test room for all three.
    test.setTimeout(300_000);
    clearRuns();
    const failure = { status: 500, message: "Mock upstream failure" };
    await resetStub(request, {
      queue: [failure, failure, failure],
      defaultReply: "YES",
    });

    await openApp(page);
    await fillRunInput(page, "I need a refund for a broken product");
    await startRunFromPanel(page);

    const runStatus = page.getByTestId("run-status");
    const banner = page.getByTestId("run-error-banner");
    await expect(banner).toBeVisible({ timeout: 90_000 });
    await expect(banner).toContainText("Run failed at Triage");
    await expect(banner).toContainText("Mock upstream failure");
    await expect(banner).toContainText("NODE_ERROR");

    const failedRunId = await runStatus.getAttribute("data-run-id");
    expect(failedRunId).toBeTruthy();
    expect(failedRunId).not.toMatch(/^pending-/);
    await expect(runStatus).toHaveAttribute("data-status", "failed");
    await expect(page.getByTestId("decision-node-triage")).toHaveAttribute(
      "data-status",
      "failed",
    );
    const step0 = page.getByTestId("step-0");
    await expect(step0).toHaveAttribute("data-status", "failed");

    // One initial attempt plus two Inngest retries, each hitting the stub.
    const afterFailures = await waitForStubRequests(request, 3, 220_000);
    expect(afterFailures).toHaveLength(3);
    for (const call of afterFailures) {
      expect(call.failedWith).toBe(500);
      expect(call.input).toContain("Is this a support request?");
    }
    // The run is marked failed on the first failed attempt so the UI can show
    // the error right away; Inngest keeps retrying in the background, which the
    // three recorded model calls above prove. The visible attempt counter can
    // stop at any of the attempts the poller managed to observe.
    await expect(step0).toContainText(/Attempt [123]/);
    await expect(page.getByTestId("retry-run")).toBeEnabled();

    // Retry restarts at the failed node with the original input.
    await page.getByTestId("retry-run").click();
    await expect(runStatus).toHaveAttribute("data-status", "completed", {
      timeout: 45_000,
    });
    const retryRunId = await runStatus.getAttribute("data-run-id");
    expect(retryRunId).toBeTruthy();
    expect(retryRunId).not.toBe(failedRunId);
    await expect(runStatus).toContainText("Retry of run");
    await expect(banner).toHaveCount(0);

    await expect(page.getByTestId("decision-node-triage")).toHaveAttribute(
      "data-status",
      "yes",
    );
    await expect(page.getByTestId("decision-node-support")).toHaveAttribute(
      "data-status",
      "yes",
    );
    await expect(page.getByTestId("decision-node-sales")).toHaveAttribute(
      "data-status",
      "idle",
    );
    await expect(page.getByTestId("step-0")).toHaveAttribute(
      "data-status",
      "succeeded",
    );
    await expect(page.getByTestId("step-1")).toHaveAttribute(
      "data-status",
      "succeeded",
    );
    await expect(page.getByTestId("step-0")).toContainText("Triage");
    await expect(page.getByTestId("step-1")).toContainText("Support");

    const allCalls = await waitForStubRequests(request, 5);
    expect(allCalls).toHaveLength(5);
    expect(allCalls[3].failedWith).toBeUndefined();
    expect(allCalls[3].reply).toBe("YES");
    expect(allCalls[3].input).toContain("Is this a support request?");
    expect(allCalls[4].reply).toBe("YES");
    expect(allCalls[4].input).toContain("1. Triage: YES");

    // The retried run is linked to the failed one and shows up in history.
    await page.getByTestId("tab-history").click();
    const rows = page.getByTestId("history-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Completed");
    await expect(rows.nth(0)).toContainText("I need a refund for a broken product");
    await expect(rows.nth(1)).toContainText("Failed");
  });
});
