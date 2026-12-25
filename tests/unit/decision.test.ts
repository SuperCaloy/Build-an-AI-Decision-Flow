import { describe, expect, it } from "vitest";
import {
  DecisionConfigError,
  InvalidDecisionError,
  buildDecisionPrompt,
  decide,
  parseDecision,
  type DecisionAsker,
  type DecisionContext,
} from "@/lib/ai/decide";

const context: DecisionContext = {
  question: "Is this a support request?",
  workflowInput: "My invoice is wrong and I need help.",
  history: [],
};

describe("parseDecision", () => {
  it("accepts YES and NO", () => {
    expect(parseDecision("YES")).toBe("YES");
    expect(parseDecision("NO")).toBe("NO");
  });

  it("normalizes whitespace, case, and one trailing period", () => {
    expect(parseDecision("  yes \n")).toBe("YES");
    expect(parseDecision(" no ")).toBe("NO");
    expect(parseDecision("NO.")).toBe("NO");
  });

  it("rejects explanations and anything that is not exactly YES or NO", () => {
    expect(parseDecision("yes, because it is a support request")).toBeNull();
    expect(parseDecision("")).toBeNull();
    expect(parseDecision("MAYBE")).toBeNull();
    expect(parseDecision("YESNO")).toBeNull();
    expect(parseDecision('"YES"')).toBeNull();
  });
});

describe("buildDecisionPrompt", () => {
  it("contains the question, the workflow input, and earlier decisions", () => {
    const prompt = buildDecisionPrompt({
      ...context,
      history: [{ label: "Triage", decision: "YES" }],
    });
    expect(prompt.input).toContain("Is this a support request?");
    expect(prompt.input).toContain("My invoice is wrong and I need help.");
    expect(prompt.input).toContain("Triage: YES");
    expect(prompt.instructions).toMatch(/only/i);
    expect(prompt.instructions).toMatch(/YES or NO/);
  });
});

describe("decide", () => {
  it("returns the parsed decision from the asker", async () => {
    const ask: DecisionAsker = async () => "YES";

    await expect(decide(context, { ask })).resolves.toBe("YES");
  });

  it("makes one repair call when the first reply is invalid", async () => {
    const replies = ["I think yes because...", "NO"];
    const requests: Array<{ instructions: string; input: string }> = [];
    const ask: DecisionAsker = async (request) => {
      requests.push(request);
      return replies.shift() ?? "";
    };

    await expect(decide(context, { ask })).resolves.toBe("NO");
    expect(requests).toHaveLength(2);
    expect(requests[1].input).toMatch(/exactly YES or NO/i);
  });

  it("fails with InvalidDecisionError when the repair reply is still invalid", async () => {
    const ask: DecisionAsker = async () => "maybe";

    await expect(decide(context, { ask })).rejects.toBeInstanceOf(
      InvalidDecisionError,
    );
  });

  it("fails with DecisionConfigError when the OpenAI key is missing", async () => {
    const previous = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      await expect(
        decide(context, { provider: "openai" }),
      ).rejects.toBeInstanceOf(DecisionConfigError);
    } finally {
      if (previous !== undefined) process.env.OPENAI_API_KEY = previous;
    }
  });

  it("answers deterministically in mock provider mode", async () => {
    const yes = await decide(
      { question: "Is this a support request?", workflowInput: "I need help with an urgent refund", history: [] },
      { provider: "mock" },
    );
    const no = await decide(
      { question: "Is this a support request?", workflowInput: "hello there", history: [] },
      { provider: "mock" },
    );
    expect(yes).toBe("YES");
    expect(no).toBe("NO");
  });

  it("sends the built prompt to the provided asker", async () => {
    let seen: { instructions: string; input: string } | undefined;
    const ask: DecisionAsker = async (request) => {
      seen = request;
      return "YES";
    };
    await decide(context, { ask });
    expect(seen?.input).toContain(context.question);
    expect(seen?.input).toContain(context.workflowInput);
  });
});
