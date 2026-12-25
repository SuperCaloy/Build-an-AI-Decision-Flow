// Local stand-in for the OpenAI Responses API, used by the Playwright suite.
//
// POST /v1/responses   -> answers with the next queued reply, or the default.
// POST /__control     -> { reset?, queue?, defaultReply?, delayMs? }
// GET  /__requests    -> every model call received since the last reset.
//
// Queue items:
//   { "reply": "YES" }                 plain text answer
//   { "raw": "maybe" }                 text that needs the repair call
//   { "status": 500, "message": "..." }  API failure with that HTTP status
//   { "delayMs": 600 }                 extra wait before answering this item
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_OPENAI_PORT ?? 4010);

const defaults = () => ({
  queue: [],
  defaultReply: "YES",
  delayMs: 0,
  requests: [],
});

let state = defaults();

function sendJson(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  response.end(payload);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function replyBody(text, model) {
  return {
    id: `resp_${randomUUID().replace(/-/g, "")}`,
    object: "response",
    created_at: Math.floor(Date.now() / 1000),
    status: "completed",
    model: typeof model === "string" ? model : "mock-model",
    output: [
      {
        id: `msg_${randomUUID().replace(/-/g, "")}`,
        type: "message",
        status: "completed",
        role: "assistant",
        content: [{ type: "output_text", text, annotations: [] }],
      },
    ],
    output_text: text,
    parallel_tool_calls: false,
    tool_choice: "auto",
    tools: [],
    usage: {
      input_tokens: 10,
      output_tokens: 1,
      total_tokens: 11,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens_details: { reasoning_tokens: 0 },
    },
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function handleResponses(request, response) {
  let body;
  try {
    body = await readBody(request);
  } catch {
    sendJson(response, 400, {
      error: { message: "Invalid JSON body", type: "invalid_request_error" },
    });
    return;
  }

  const item = state.queue.length > 0 ? state.queue.shift() : {};
  const record = {
    at: new Date().toISOString(),
    model: body.model ?? null,
    instructions: typeof body.instructions === "string" ? body.instructions : null,
    input: typeof body.input === "string" ? body.input : null,
    maxOutputTokens: body.max_output_tokens ?? null,
  };
  state.requests.push(record);

  const delay = item.delayMs ?? state.delayMs;
  if (delay > 0) await sleep(delay);

  if (typeof item.status === "number" && item.status >= 400) {
    record.failedWith = item.status;
    sendJson(response, item.status, {
      error: {
        message: item.message ?? `Mock failure ${item.status}`,
        type: "server_error",
        param: null,
        code: null,
      },
    });
    return;
  }

  const text =
    typeof item.raw === "string"
      ? item.raw
      : typeof item.reply === "string"
        ? item.reply
        : state.defaultReply;
  record.reply = text;
  sendJson(response, 200, replyBody(text, body.model));
}

async function handleControl(request, response) {
  let body;
  try {
    body = await readBody(request);
  } catch {
    sendJson(response, 400, { error: "Invalid JSON body" });
    return;
  }
  if (body.reset) state = defaults();
  if (typeof body.defaultReply === "string") state.defaultReply = body.defaultReply;
  if (typeof body.delayMs === "number") state.delayMs = body.delayMs;
  if (Array.isArray(body.queue)) {
    state.queue = body.queue.map((item) => ({ ...item }));
  }
  sendJson(response, 200, {
    queue: state.queue.length,
    defaultReply: state.defaultReply,
    delayMs: state.delayMs,
  });
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${PORT}`);

  if (request.method === "POST" && url.pathname === "/v1/responses") {
    void handleResponses(request, response);
    return;
  }
  if (request.method === "POST" && url.pathname === "/__control") {
    void handleControl(request, response);
    return;
  }
  if (request.method === "GET" && url.pathname === "/__requests") {
    sendJson(response, 200, { requests: state.requests });
    return;
  }
  if (request.method === "GET" && url.pathname === "/__health") {
    sendJson(response, 200, { ok: true });
    return;
  }
  sendJson(response, 404, { error: "Not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-openai] listening on http://127.0.0.1:${PORT}`);
});
