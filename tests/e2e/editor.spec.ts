import { expect, test } from "@playwright/test";
import { connectHandles, openApp } from "./helpers";

test.describe("Workflow editor", () => {
  test("loads the starter template with nodes, branches, and a start node", async ({
    page,
  }) => {
    await openApp(page);

    const triage = page.getByTestId("decision-node-triage");
    const support = page.getByTestId("decision-node-support");
    const sales = page.getByTestId("decision-node-sales");
    await expect(triage).toBeVisible();
    await expect(support).toBeVisible();
    await expect(sales).toBeVisible();

    await expect(triage).toContainText("Triage");
    await expect(triage).toContainText("Is this a support request?");
    await expect(support).toContainText("Support");
    await expect(sales).toContainText("Sales");

    await expect(triage).toHaveAttribute("data-status", "idle");
    await expect(page.getByTestId("node-start-triage")).toBeVisible();
    await expect(page.getByTestId("node-start-support")).toHaveCount(0);
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Support or Sales",
    );

    const yesEdge = page.getByTestId("edge-edge-triage-yes");
    const noEdge = page.getByTestId("edge-edge-triage-no");
    await expect(yesEdge).toHaveAttribute("data-branch", "yes");
    await expect(noEdge).toHaveAttribute("data-branch", "no");
    await expect(page.getByTestId("edge-label-edge-triage-yes")).toHaveText(
      "YES",
    );
    await expect(page.getByTestId("edge-label-edge-triage-no")).toHaveText(
      "NO",
    );
  });

  test("adds, edits, connects, starts, and persists a node across reload", async ({
    page,
  }) => {
    await openApp(page);

    await page.getByTestId("add-node").click();
    const created = page.getByTestId("decision-node-decision-4");
    await expect(created).toBeVisible();
    await expect(page.getByTestId("panel-node")).toBeVisible();
    await expect(page.getByTestId("node-label-input")).toHaveValue(
      "Decision 4",
    );

    // Edit the label and the decision question.
    await page.getByTestId("node-label-input").fill("Enterprise check");
    await page
      .getByTestId("node-prompt-input")
      .fill("Is this an enterprise lead?");
    await expect(created).toContainText("Enterprise check");
    await expect(created).toContainText("Is this an enterprise lead?");
    await expect(page.getByTestId("branch-yes")).toContainText("Ends the run");
    await expect(page.getByTestId("branch-no")).toContainText("Ends the run");

    // Drag from the new node's YES handle to Support's input handle.
    await connectHandles(
      page,
      { nodeId: "decision-4", handleId: "yes" },
      { nodeId: "support", handleId: "in" },
    );
    const newEdge = page.getByTestId("edge-edge-decision-4-yes");
    await expect(newEdge).toHaveAttribute("data-branch", "yes");
    await expect(
      page.getByTestId("edge-label-edge-decision-4-yes"),
    ).toHaveText("YES");
    await expect(page.getByTestId("branch-yes")).toContainText("Support");
    await expect(page.getByTestId("branch-no")).toContainText("Ends the run");

    // Promote the new node to the start of the workflow.
    await page.getByTestId("set-start-node").click();
    await expect(page.getByTestId("node-start-decision-4")).toBeVisible();
    await expect(page.getByTestId("node-start-triage")).toHaveCount(0);
    await expect(created).toHaveAttribute("data-start", "true");

    // Everything above must survive a reload (localStorage persistence).
    await page.reload();
    await expect(page.getByTestId("decision-node-triage")).toBeVisible();
    await expect(page.getByTestId("decision-node-decision-4")).toBeVisible();
    await expect(page.getByTestId("node-start-decision-4")).toBeVisible();
    await expect(page.getByTestId("node-start-triage")).toHaveCount(0);
    await expect(
      page.getByTestId("edge-edge-decision-4-yes"),
    ).toHaveAttribute("data-branch", "yes");
    await expect(
      page.getByTestId("edge-label-edge-decision-4-yes"),
    ).toHaveText("YES");

    await page.getByTestId("decision-node-decision-4").click();
    await expect(page.getByTestId("panel-node")).toBeVisible();
    await expect(page.getByTestId("node-label-input")).toHaveValue(
      "Enterprise check",
    );
    await expect(page.getByTestId("node-prompt-input")).toHaveValue(
      "Is this an enterprise lead?",
    );
    await expect(page.getByTestId("branch-yes")).toContainText("Support");
    await expect(page.getByTestId("set-start-node")).toBeDisabled();
  });
});
