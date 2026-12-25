import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { openApp } from "./helpers";

function toast(page: Page, text: string) {
  return page.locator("[data-sonner-toast]").filter({ hasText: text });
}

async function renameWorkflow(page: Page, name: string): Promise<void> {
  const input = page.getByTestId("workflow-name");
  await input.fill(name);
  await input.press("Enter");
  await expect(input).toHaveValue(name);
}

test.describe("Workflow library", () => {
  test("saves, renames, updates, reloads, and deletes workflows", async ({
    page,
  }) => {
    await openApp(page);
    await renameWorkflow(page, "Refund Triage");

    // Save the current canvas for the first time.
    await page.getByTestId("open-library").click();
    const dialog = page.getByTestId("library-dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("library-save-name")).toHaveValue(
      "Refund Triage",
    );
    await expect(dialog).toContainText("Nothing saved yet");

    await page.getByTestId("library-save").click();
    await expect(page.getByTestId("library-saved-note")).toContainText(
      'Saved "Refund Triage" to your library.',
    );
    await expect(dialog).toContainText("Update this workflow");
    await expect(page.getByTestId("library-save-as")).toBeVisible();
    const items = page.getByTestId("library-item");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("Refund Triage");
    await expect(items.first()).toContainText("3 nodes");
    await expect(items.first()).toContainText("Current");
    await expect(
      toast(page, 'Saved "Refund Triage" to the library.'),
    ).toBeVisible();

    // Escape closes the dialog.
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // Add a fourth node so the saved copy and the canvas drift apart.
    await page.getByTestId("add-node").click();
    const created = page.getByTestId("decision-node-decision-4");
    await expect(created).toBeVisible();
    await expect(page.getByTestId("panel-node")).toBeVisible();
    await expect(page.getByTestId("node-label-input")).toHaveValue(
      "Decision 4",
    );

    // Rename the saved workflow and make sure the save field follows it.
    await page.getByTestId("open-library").click();
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("library-save-name")).toHaveValue(
      "Refund Triage",
    );
    await page.getByTestId("library-rename").click();
    const renameInput = page.getByTestId("library-rename-input");
    await expect(renameInput).toHaveValue("Refund Triage");
    await renameInput.fill("Refund Triage v2");
    await renameInput.press("Enter");
    await expect(page.getByTestId("library-item")).toHaveCount(1);
    await expect(page.getByTestId("library-item")).toContainText(
      "Refund Triage v2",
    );
    await expect(page.getByTestId("library-save-name")).toHaveValue(
      "Refund Triage v2",
    );
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Refund Triage v2",
    );

    // Update the saved copy with the 4-node canvas.
    await page.getByTestId("library-save").click();
    await expect(page.getByTestId("library-saved-note")).toContainText(
      'Saved "Refund Triage v2" to your library.',
    );
    await expect(
      toast(page, 'Updated "Refund Triage v2".'),
    ).toBeVisible();
    await expect(page.getByTestId("library-item")).toContainText(
      "Refund Triage v2",
    );
    await expect(page.getByTestId("library-item")).toContainText("4 nodes");

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Refund Triage v2",
    );

    // Delete the selected node; the canvas change survives a reload.
    await page.getByTestId("delete-node").click();
    await expect(created).toHaveCount(0);
    await expect(page.getByTestId("decision-node-triage")).toBeVisible();
    await expect(page.getByTestId("panel-node")).toContainText(
      "Select a node to edit it",
    );

    await page.reload();
    await expect(page.getByTestId("decision-node-triage")).toBeVisible();
    await expect(page.getByTestId("decision-node-support")).toBeVisible();
    await expect(page.getByTestId("decision-node-sales")).toBeVisible();
    await expect(
      page.getByTestId("decision-node-decision-4"),
    ).toHaveCount(0);
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Refund Triage v2",
    );

    // Load the saved 4-node copy back onto the canvas.
    await page.getByTestId("open-library").click();
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("library-item")).toHaveCount(1);
    await expect(page.getByTestId("library-item")).toContainText("4 nodes");
    await page.getByTestId("library-load").click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByTestId("decision-node-decision-4"),
    ).toBeVisible();
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Refund Triage v2",
    );
    await expect(page.getByTestId("panel-node")).toContainText(
      "Select a node to edit it",
    );
    await expect(toast(page, 'Loaded "Refund Triage v2".')).toBeVisible();

    // Replace the canvas with the starter template.
    await page.getByTestId("open-library").click();
    await expect(dialog).toBeVisible();
    await page.getByTestId("library-template").click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByTestId("decision-node-decision-4"),
    ).toHaveCount(0);
    await expect(page.getByTestId("node-start-triage")).toBeVisible();
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Support or Sales",
    );

    // Delete the saved copy; the canvas stays on the template.
    await page.getByTestId("open-library").click();
    await expect(page.getByTestId("library-item")).toHaveCount(1);
    await page.getByTestId("library-delete").click();
    await expect(page.getByTestId("library-delete-confirm")).toBeVisible();
    await page.getByTestId("library-delete-confirm").click();
    await expect(page.getByTestId("library-item")).toHaveCount(0);
    await expect(dialog).toContainText("Nothing saved yet");
    await expect(page.getByTestId("decision-node-triage")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("workflow-name")).toHaveValue(
      "Support or Sales",
    );
  });
});

test.describe("Workflow export and import", () => {
  test("exports the canvas as JSON and imports valid and invalid files", async ({
    page,
  }) => {
    await openApp(page);
    await renameWorkflow(page, "Export Check");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-workflow").click(),
    ]);
    expect(download.suggestedFilename()).toBe("export-check.flow.json");
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const exported = JSON.parse(
      await readFile(downloadPath as string, "utf8"),
    ) as {
      version: number;
      name: string;
      graph: {
        startNodeId: string;
        nodes: Array<{
          id: string;
          type: string;
          position: { x: number; y: number };
          data: { label: string; prompt: string };
        }>;
        edges: Array<{
          id: string;
          source: string;
          target: string;
          sourceHandle: string;
          data: { branch: string };
        }>;
      };
    };

    expect(exported.version).toBe(1);
    expect(exported.name).toBe("Export Check");
    expect(exported.graph.startNodeId).toBe("triage");
    expect(exported.graph.nodes).toHaveLength(3);
    expect(exported.graph.edges).toHaveLength(2);
    expect(exported.graph.nodes[0]).toEqual({
      id: "triage",
      type: "decision",
      position: { x: 60, y: 170 },
      data: { label: "Triage", prompt: "Is this a support request?" },
    });
    expect(exported.graph.nodes.map((node) => node.id)).toEqual([
      "triage",
      "support",
      "sales",
    ]);
    expect(exported.graph.edges).toEqual([
      {
        id: "edge-triage-yes",
        source: "triage",
        target: "support",
        sourceHandle: "yes",
        data: { branch: "yes" },
      },
      {
        id: "edge-triage-no",
        source: "triage",
        target: "sales",
        sourceHandle: "no",
        data: { branch: "no" },
      },
    ]);
    await expect(
      toast(page, 'Exported "Export Check".'),
    ).toBeVisible();

    // Import a valid workflow file.
    const importInput = page.getByTestId("import-input");
    const nameInput = page.getByTestId("workflow-name");
    const validImport = {
      version: 1,
      name: "Imported Flow",
      graph: {
        nodes: [
          {
            id: "only",
            type: "decision",
            position: { x: 80, y: 120 },
            data: { label: "Only decision", prompt: "Is it true?" },
          },
        ],
        edges: [],
        startNodeId: "only",
      },
    };
    await importInput.setInputFiles({
      name: "imported.flow.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(validImport), "utf8"),
    });

    await expect(page.getByTestId("decision-node-only")).toBeVisible();
    await expect(page.getByTestId("decision-node-triage")).toHaveCount(0);
    await expect(page.getByTestId("node-start-only")).toBeVisible();
    await expect(nameInput).toHaveValue("Imported Flow");
    await expect(page.getByTestId("panel-node")).toContainText(
      "Select a node to edit it",
    );
    await expect(
      toast(page, 'Imported "Imported Flow".'),
    ).toBeVisible();

    // An unsupported export version is rejected without touching the canvas.
    await importInput.setInputFiles({
      name: "broken.flow.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ version: 99 }), "utf8"),
    });
    await expect(
      toast(page, "Could not import broken.flow.json."),
    ).toBeVisible();
    await expect(page.getByTestId("decision-node-only")).toBeVisible();
    await expect(page.getByTestId("decision-node-triage")).toHaveCount(0);
    await expect(nameInput).toHaveValue("Imported Flow");

    // The file input resets after each pick, so a second bad file (not even
    // JSON) is still handled instead of being ignored as the same value.
    await importInput.setInputFiles({
      name: "broken-2.flow.json",
      mimeType: "application/json",
      buffer: Buffer.from("{not json", "utf8"),
    });
    await expect(
      toast(page, "Could not import broken-2.flow.json."),
    ).toBeVisible();
    await expect(page.getByTestId("decision-node-only")).toBeVisible();
    await expect(page.getByTestId("decision-node-triage")).toHaveCount(0);
    await expect(nameInput).toHaveValue("Imported Flow");
  });
});
