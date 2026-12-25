import { expect, test } from "@playwright/test";
import {
  clearRuns,
  fillRunInput,
  openApp,
  resetStub,
  runStarterGraphViaApi,
  startRunFromPanel,
} from "./helpers";

test.describe("Run history", () => {
  test("lists runs newest first and replays a past run on the canvas and in the logs", async ({
    page,
    request,
  }) => {
    clearRuns();

    // Older run: every question answers NO, so Triage routes to Sales.
    await resetStub(request, { defaultReply: "NO", queue: [] });
    const older = await runStarterGraphViaApi(
      request,
      "First run about pricing",
    );
    expect(older.status).toBe("completed");
    expect(older.steps.map((step) => step.decision)).toEqual(["NO", "NO"]);

    // Newer run: every question answers YES, so Triage routes to Support.
    await resetStub(request, { defaultReply: "YES", queue: [] });
    await openApp(page);
    await fillRunInput(page, "Second run about a refund");
    await startRunFromPanel(page);

    const runStatus = page.getByTestId("run-status");
    await expect(runStatus).toHaveAttribute("data-status", "completed", {
      timeout: 30_000,
    });
    const newerId = await runStatus.getAttribute("data-run-id");
    expect(newerId).toBeTruthy();
    expect(newerId).not.toBe(older.id);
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

    await page.getByTestId("tab-history").click();
    const rows = page.getByTestId("history-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute("data-run-id", newerId as string);
    await expect(rows.nth(1)).toHaveAttribute("data-run-id", older.id);
    await expect(rows.nth(0)).toContainText("Second run about a refund");
    await expect(rows.nth(0)).toContainText("Completed");
    await expect(rows.nth(0)).toContainText("Latest");
    await expect(rows.nth(1)).toContainText("First run about pricing");
    await expect(rows.nth(1)).toContainText("Completed");
    await expect(rows.nth(1)).toContainText("2 steps");
    await expect(rows.nth(1)).not.toContainText("Latest");

    // Replay the older run: the canvas and the logs switch to it.
    await rows.nth(1).click();
    const banner = page.getByTestId("viewing-banner");
    await expect(banner).toBeVisible();
    await expect(runStatus).toHaveAttribute("data-run-id", older.id);
    await expect(runStatus).toHaveAttribute("data-status", "completed");
    await expect(runStatus).toContainText("First run about pricing");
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
    await expect(page.getByTestId("edge-edge-triage-yes")).toHaveAttribute(
      "data-traversed",
      "false",
    );

    await page.getByTestId("tab-logs").click();
    const logs = page.getByTestId("logs-scroll");
    await expect(logs).toHaveAttribute("data-run-id", older.id);
    await expect(page.getByTestId("panel-logs")).toContainText("Past run");
    const lines = page.getByTestId("log-line");
    await expect(lines).toHaveCount(7);
    await expect(lines.nth(2)).toContainText(
      "Step 1 [Triage] asked: Is this a support request?",
    );
    await expect(lines.nth(3)).toContainText(
      "Step 1 [Triage]: Decision: NO, following the NO edge.",
    );
    await expect(lines.nth(4)).toContainText(
      "Step 2 [Sales] asked: Is this customer asking about pricing, plans, or a demo?",
    );
    await expect(lines.nth(5)).toContainText(
      "Step 2 [Sales]: Decision: NO, no NO edge connected, ending the run.",
    );
    await expect(lines.nth(6)).toContainText("Run completed.");

    // Back to the latest run from the Run tab.
    await page.getByTestId("tab-run").click();
    await expect(banner).toBeVisible();
    await page.getByTestId("return-to-live").click();
    await expect(banner).toHaveCount(0);
    await expect(runStatus).toHaveAttribute("data-run-id", newerId as string);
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

    // Selecting the latest row in history also returns to the live run.
    await page.getByTestId("tab-history").click();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute("data-selected", "true");
    await expect(rows.nth(1)).toHaveAttribute("data-selected", "false");
    await rows.nth(0).click();
    await expect(page.getByTestId("panel-run")).toBeVisible();
    await expect(banner).toHaveCount(0);
    await expect(runStatus).toHaveAttribute("data-run-id", newerId as string);
    await expect(runStatus).toHaveAttribute("data-status", "completed");
  });
});
