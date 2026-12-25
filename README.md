# Decision Flow

Decision Flow turns a YES/NO decision tree into a runnable AI workflow. You draw decision nodes on a canvas, connect their YES and NO branches, and send a piece of text through the graph. At each visited node an AI model answers one question about that text, and the answer picks the next branch. The canvas, the logs, and the run history update while the run moves.

## What you need

- Node.js 22 or newer and npm. The app is built and tested on Node 22.20.
- An OpenAI API key, or the offline mock provider (`AI_PROVIDER=mock`, see [Use the offline mock provider](#use-the-offline-mock-provider)).
- Ports 3000 (app) and 8288 (Inngest dev server) free.

## Run the app

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` next to `.env.example` and set your key:

   ```bash
   OPENAI_API_KEY=sk-...
   ```

   Keep `AI_PROVIDER=openai` (the default). Leave the other values as they are.

3. Start the app and the workflow engine together:

   ```bash
   npm run dev:all
   ```

4. Open <http://localhost:3000>.

`dev:all` runs `next dev` on port 3000 and `inngest-cli dev` on port 8288. The Inngest dev server finds the app automatically. If you prefer two terminals, run `npm run dev` and `npm run inngest:dev` separately, or point the dev server at the app yourself:

```bash
npx inngest-cli dev -u http://localhost:3000/api/inngest
```

Runs need both processes. Without the Inngest dev server the Run tab shows "Could not reach the Inngest dev server".

## Build a workflow

- **Add a node.** Click "Add node" on the canvas, or "Add decision node" in the Node tab when nothing is selected. The new node appears near the center of the canvas and opens in the Node tab.
- **Edit a node.** Click a node to open it in the Node tab. Change its Label and its Decision question, then press Tab or click outside the field. The same tab shows where the YES and NO branches lead.
- **Pick the start node.** Select a node and click "Set as start node". Every run begins there.
- **Connect a branch.** Drag from the green YES handle (top right of a node) or the red NO handle (bottom right) onto another node. A branch holds one edge: connecting a new target replaces the old edge for that branch.
- **Delete a node.** Select it and press Delete or Backspace, or click Delete in the Node tab. Its edges are removed with it. If it was the start node, choose a new one.
- **Move around.** Drag nodes and the canvas, scroll to zoom, drag the minimap in the bottom right, or click "Fit view" to frame the whole graph again.

The Run tab checks the graph before a run starts. Blocking problems (no start node, an empty question or label, a duplicate branch, an edge pointing at a deleted node) are listed in red, and errors tied to a node jump to that node when clicked. Nodes that cannot be reached from the start node are listed as warnings and do not block the run.

Your canvas and workflow name are saved in this browser as you edit, so a page reload keeps them.

## Run a workflow

1. Open the Run tab and paste text into Input (up to 8,000 characters).
2. Click "Run workflow" or press Ctrl+Enter (Cmd+Enter on Mac).
3. Watch the canvas. The node being decided is marked as running, the branch taken from the previous node animates, and answered nodes keep their YES or NO color. The Run tab lists each visit with its decision ("Asking AI" while it waits) and the total run time.
4. Open the Logs tab for the step by step log: queued, started, each question asked, each decision and the edge it followed, then completed or failed.

The same input goes to every node. The run ends when the chosen branch has no edge attached. A run that visits more than 50 nodes stops with `MAX_STEPS_EXCEEDED`, which catches loops that never reach an end.

While a run is active the page checks for updates twice a second. If two checks in a row fail, the Run tab shows "Live updates paused" and keeps retrying.

## When a node fails

A node can fail because the model call failed (for example a 500 error or a rejected key) or because the model would not answer YES or NO (see [How a node decides](#how-a-node-decides)).

- The Run tab shows "Run failed at <node>" with the message and an error code, and the failed node turns red on the canvas.
- The failure appears as soon as the first attempt fails. The workflow engine still retries that node up to two more times in the background (three attempts total). Each attempt starts from the last finished step, so earlier nodes are not asked again.
- Click "Retry from failed node" to start a new run with the original input, starting at the failed node. The new run uses the current canvas, not the canvas from the failed run, and is labeled "Retry of run ...". The button is hidden if the failed node is no longer on the canvas.
- A missing or rejected API key (`AI_CONFIG`) is not retried. Fix the key in `.env.local`, restart the dev server, then use "Retry from failed node".

## See what happened

- **Logs tab.** The log for the run shown on the canvas. It switches between runs as you select them.
- **History tab.** Every saved run, newest first, with its status, input preview, workflow name, step count, and run id. The latest run carries a "Latest" pill. The tab lists the 25 most recent runs.
- **Replay a past run.** Click a run in History. The canvas and the Logs tab switch to that run, and the Run tab shows a "Viewing a past run from history" banner. Click "Back to latest" or select the newest run to return to the live run.
- **Refresh.** Use Refresh in the History tab to reload the list after runs finish or after old files are removed.

Runs are stored as JSON files in `.data/runs` on the machine running the app (`RUN_STORE_DIR` overrides the folder). Deleting a run's file removes it from history. Run history is shared by all workflows.

## Save, reuse, and share workflows

**Library.** Open Library in the header to keep named copies of your canvas in this browser. The name field starts with the workflow name.

- "Save workflow" stores the canvas the first time. After that "Update saved" overwrites the saved copy and "Save as new" stores another copy under the name in the field.
- Each saved item has Load, Rename, and Delete. Rename updates the saved copy; if it is the workflow on the canvas, the header name follows it. Delete asks for confirmation and leaves the canvas open.
- "Use template" replaces the canvas with the starter workflow, "Support or Sales".

**Export and import.** Export downloads the current workflow as `<name>.flow.json`, for example `refund-triage.flow.json`. Import reads a file in the same format and replaces the canvas with it. Import does not add the workflow to the Library. A file that is not valid JSON or not a version 1 workflow export is rejected with "Could not import <file>." and the canvas is left as it was.

## How a node decides

For every visit the model receives the input text, the node's decision question, the decisions made earlier in the run, and an instruction to reply with exactly `YES` or `NO`.

- Case and a trailing period do not matter: `yes`, `Yes.`, and `YES` are all accepted as YES.
- If the reply is anything else, the node asks once more and quotes the bad reply. If the second reply is still not YES or NO, the step fails with `INVALID_DECISION`.
- The model call runs on the server with the OpenAI Responses API. It uses the model in `OPENAI_MODEL` (default `gpt-4o-mini`) and allows at most 16 output tokens.

### Use the offline mock provider

Set `AI_PROVIDER=mock` in `.env.local` and restart the dev server to run the whole app without an API key. The mock ignores the decision question and answers YES when the input contains one of these words: `yes`, `help`, `support`, `urgent`, `refund`, `broken`, `error`, `pricing`, `demo`, `buy`, `invoice`, `account`. Any other input answers NO. Matching ignores case and checks whole words only.

## Configuration

Set these in `.env.local` (see `.env.example`).

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `OPENAI_API_KEY` | none | Server side OpenAI key. Required when `AI_PROVIDER=openai`. |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model used for every decision. |
| `OPENAI_BASE_URL` | none | Point the OpenAI SDK at a compatible endpoint or a local stub. |
| `AI_PROVIDER` | `openai` | `openai` or `mock`. |
| `INNGEST_DEV` | none | Set to `1` to use the local Inngest dev server on port 8288. `next dev` already does this. |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | none | Only for Inngest Cloud in production. |
| `RUN_STORE_DIR` | `.data/runs` | Folder for saved run files. |

## API

| Route | What it does |
| :--- | :--- |
| `POST /api/workflows/run` | Body: `{ workflowId?, workflowName, graph, input, startNodeId?, retryOf? }`. Returns `202 { runId, warnings }`. `400 { errors }` for a bad graph or body, `503` with code `AI_CONFIG` when the key is missing, `502` with code `ENQUEUE_FAILED` when Inngest cannot be reached. |
| `GET /api/runs?limit=25` | `{ runs }`, newest first. `limit` accepts 1 to 100. |
| `GET /api/runs/<runId>` | `{ run }`, or `404` when the run does not exist. |
| `/api/inngest` | Endpoint used by the Inngest dev server and Inngest Cloud. |

## Tests

Run these from `Build an AI Decision Flow/`.

```bash
npm test            # Vitest unit tests
npm run typecheck   # TypeScript, including the end to end specs
npm run lint        # ESLint
npm run build       # Production build
npm run test:e2e    # Playwright end to end suite
```

The end to end suite starts its own stack: a local OpenAI stub on port 4010, Next dev on port 3100 with run files in `.data/e2e-runs`, and an Inngest dev server on port 8288. Stop your own dev servers on those ports first, and install the browser once with `npx playwright install chromium`. The suite never calls the real OpenAI API. After a failure, the HTML report is in `playwright-report/` and traces and screenshots are in `test-results/`.

## Limits and notes

- Workflows, the Library, and the editor draft live in this browser's local storage. They do not follow you to another browser or machine. Use Export and Import to move a workflow.
- Run history is a folder of JSON files on the server machine. It suits local development and single server hosting, not serverless or multi instance deployments.
- The app has no sign in. Anyone who can open it can run workflows and spend your OpenAI credit.
- Retrying uses the current canvas, so editing the failed node's question before clicking "Retry from failed node" changes how the retry answers.
- On a failed run the panel can stop at the first failed attempt while background retries continue. The attempt count shown is the last one the page saw before the run was marked failed.

## Troubleshooting

| What you see | Cause | What to do |
| :--- | :--- | :--- |
| "Could not reach the Inngest dev server" (`ENQUEUE_FAILED`) | The Inngest dev server is not running on port 8288. | Start it with `npm run inngest:dev`, or use `npm run dev:all`. |
| "OPENAI_API_KEY is missing" (`AI_CONFIG`) | `AI_PROVIDER=openai` but no key is set. | Add `OPENAI_API_KEY` to `.env.local` and restart, or set `AI_PROVIDER=mock`. |
| "OpenAI rejected the API key" (`AI_CONFIG`) | The key is wrong, revoked, or has no access. | Replace `OPENAI_API_KEY` in `.env.local` and restart. |
| "The model did not answer YES or NO" (`INVALID_DECISION`) | Two replies in a row were not YES or NO. | Reword the decision question so it can be answered yes or no, or pick a stronger `OPENAI_MODEL`, then retry. |
| Run stays on "Queued" | The Inngest dev server accepted the run but is not executing it. | Check the Inngest terminal. Open <http://localhost:8288> and confirm the app appears under Apps. |
| Run failed with `MAX_STEPS_EXCEEDED` | The graph loops for more than 50 visits. | Break the loop with a node whose branch ends the run. |
| The Run button is disabled | A run is already in progress, or the graph has a blocking problem. | Wait for the run to finish, or fix the listed errors. |
| Port 3000 or 8288 is already in use | Another dev server or Inngest instance is running. | Stop it, or start Next on another port and pass that URL to `inngest-cli dev -u`. |
