import OpenAI from "openai";
import type { Decision } from "@/lib/workflow/schema";

export type DecisionHistoryEntry = {
  label: string;
  decision: Decision;
};

export type DecisionContext = {
  question: string;
  workflowInput: string;
  history: DecisionHistoryEntry[];
};

export type DecisionAsker = (request: {
  instructions: string;
  input: string;
}) => Promise<string>;

export type DecideOptions = {
  ask?: DecisionAsker;
  provider?: string;
  model?: string;
  apiKey?: string;
  baseURL?: string;
};

export class DecisionConfigError extends Error {
  readonly code = "AI_CONFIG";

  constructor(message: string) {
    super(message);
    this.name = "DecisionConfigError";
  }
}

export class InvalidDecisionError extends Error {
  readonly code = "INVALID_DECISION";

  constructor(message: string) {
    super(message);
    this.name = "InvalidDecisionError";
  }
}

export const DECISION_INSTRUCTIONS =
  "You are a decision node in a visual workflow. Answer the decision question about the workflow input with exactly one word: YES or NO. Reply with only YES or NO. Do not explain, add punctuation, or say anything else.";

export function parseDecision(raw: string): Decision | null {
  const normalized = raw.trim().toUpperCase().replace(/\.$/, "").trim();
  return normalized === "YES" || normalized === "NO" ? normalized : null;
}

export function buildDecisionPrompt(context: DecisionContext): {
  instructions: string;
  input: string;
} {
  const historyLines =
    context.history.length > 0
      ? context.history
          .map((entry, index) => `${index + 1}. ${entry.label}: ${entry.decision}`)
          .join("\n")
      : "None yet.";

  const input = [
    "Workflow input:",
    context.workflowInput.trim() || "(empty)",
    "",
    "Decision question:",
    context.question.trim(),
    "",
    "Previous decisions:",
    historyLines,
  ].join("\n");

  return { instructions: DECISION_INSTRUCTIONS, input };
}

function repairInput(originalInput: string, previousReply: string): string {
  const excerpt = previousReply.trim().slice(0, 80);
  return `${originalInput}\n\nYour previous reply was: ${JSON.stringify(excerpt)}\nReply with exactly YES or NO and nothing else.`;
}

function excerpt(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "(empty reply)";
  return trimmed.length > 80 ? `${trimmed.slice(0, 80)}...` : trimmed;
}

function mockDecision(context: DecisionContext): Decision {
  // Offline demo provider: deterministic keyword check on the workflow input only.
  return /\b(yes|help|support|urgent|refund|broken|error|pricing|demo|buy|invoice|account)\b/i.test(
    context.workflowInput,
  )
    ? "YES"
    : "NO";
}

function createOpenAIAsser(options: DecideOptions): DecisionAsker {
  const apiKey = (options.apiKey ?? process.env.OPENAI_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new DecisionConfigError(
      "OPENAI_API_KEY is missing. Add it to .env.local, or set AI_PROVIDER=mock for an offline demo.",
    );
  }

  const client = new OpenAI({
    apiKey,
    baseURL: options.baseURL ?? (process.env.OPENAI_BASE_URL?.trim() || undefined),
    maxRetries: 0,
  });
  const model =
    options.model ?? (process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini");

  return async ({ instructions, input }) => {
    try {
      const response = await client.responses.create({
        model,
        instructions,
        input,
        max_output_tokens: 16,
      });
      return response.output_text ?? "";
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        throw new DecisionConfigError(
          "OpenAI rejected the API key. Check OPENAI_API_KEY in .env.local.",
        );
      }
      throw error;
    }
  };
}

/**
 * Ask an LLM whether the decision question is true for the workflow input.
 * Returns only YES or NO. Makes one repair call when the reply is not exact.
 */
export async function decide(
  context: DecisionContext,
  options: DecideOptions = {},
): Promise<Decision> {
  const provider = (
    options.provider ??
    process.env.AI_PROVIDER ??
    "openai"
  ).toLowerCase();

  if (provider === "mock") {
    return mockDecision(context);
  }
  if (provider !== "openai") {
    throw new DecisionConfigError(
      `Unknown AI_PROVIDER "${provider}". Use "openai" or "mock".`,
    );
  }

  const ask = options.ask ?? createOpenAIAsser(options);
  const prompt = buildDecisionPrompt(context);

  const firstReply = await ask(prompt);
  const firstDecision = parseDecision(firstReply);
  if (firstDecision) return firstDecision;

  const secondReply = await ask({
    instructions: prompt.instructions,
    input: repairInput(prompt.input, firstReply),
  });
  const secondDecision = parseDecision(secondReply);
  if (secondDecision) return secondDecision;

  throw new InvalidDecisionError(
    `The model did not answer YES or NO. First reply: ${excerpt(firstReply)}. Repair reply: ${excerpt(secondReply)}.`,
  );
}
