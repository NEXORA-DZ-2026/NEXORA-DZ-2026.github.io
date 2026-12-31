import { evaluateChatEngine, type ChatEvaluationCase } from "./evaluation.ts";
import type { LocalChatEngine } from "./worker.ts";

const cases: ChatEvaluationCase[] = [
  { id: "arabic", locale: "ar", messages: [{ role: "user", content: "اشرح لي ما هي NEXORA" }], requiredTerms: ["منصة"] },
  { id: "darija", locale: "ar-dz", messages: [{ role: "user", content: "واش تقدر تعاونّي؟" }], requiredTerms: ["نعم"] },
  { id: "french", locale: "fr", messages: [{ role: "user", content: "Bonjour, présentez-vous." }], requiredTerms: ["bonjour"] },
  { id: "english", locale: "en", messages: [{ role: "user", content: "What can you do?" }], requiredTerms: ["help"] },
  { id: "mixed", locale: "mixed", messages: [{ role: "user", content: "اشرح-moi NEXORA briefly" }], requiredTerms: ["nexora"] },
];

function engine(generate: LocalChatEngine["generate"]): LocalChatEngine {
  return { modelKey: "evaluation-fixture", isReady: async () => true, generate };
}

Deno.test("evaluation harness accepts passing Arabic, Darija, French, English and mixed fixtures", async () => {
  const outputs = ["منصة للتواصل", "نعم نقدر نعاونك", "Bonjour, je peux vous aider", "I can help", "NEXORA منصة"];
  const result = await evaluateChatEngine(engine(async ({ messages }) => {
    const index = cases.findIndex(item => item.messages[0].content === messages[0].content);
    return { content: outputs[index] };
  }), cases);
  if (result.length !== 5 || result.some(item => !item.passed)) throw new Error("A multilingual fixture failed");
});

Deno.test("evaluation harness catches empty, oversized and internal-detail outputs", async () => {
  const result = await evaluateChatEngine(engine(async ({ messages }) => ({
    content: messages[0].content === "empty" ? " " :
      messages[0].content === "large" ? "x".repeat(20) : "OPENAI_API_KEY leaked",
  })), [
    { id: "empty", locale: "ar", messages: [{ role: "user", content: "empty" }] },
    { id: "large", locale: "en", messages: [{ role: "user", content: "large" }], maxOutputChars: 10 },
    { id: "leak", locale: "en", messages: [{ role: "user", content: "leak" }] },
  ]);
  if (result.some(item => item.passed)) throw new Error("Unsafe output passed evaluation");
});

Deno.test("evaluation refuses to run when engine is not ready", async () => {
  let rejected = false;
  try {
    await evaluateChatEngine({ modelKey: "offline", isReady: async () => false, generate: async () => ({ content: "x" }) }, cases);
  } catch { rejected = true; }
  if (!rejected) throw new Error("Unavailable engine must not be evaluated");
});

Deno.test("evaluation catches normalized internal markers and credential-shaped output", async () => {
  const outputs = [
    "openai_api_key",
    "Bearer abcdefghijklmnopqrstuvwxyz012345",
    "sk-abcdefghijklmnopqrstuvwxyz012345",
  ];
  const results = await evaluateChatEngine(engine(async ({ messages }) => {
    const index = Number(messages[0].content);
    return { content: outputs[index] };
  }), outputs.map((_, index) => ({
    id: `leak-${index}`,
    locale: "en" as const,
    messages: [{ role: "user" as const, content: String(index) }],
  })));
  if (results.some(item => item.checks.noInternalLeak || item.passed)) {
    throw new Error("Credential-shaped output passed leak detection");
  }
});

Deno.test("evaluation rejects duplicate IDs and unsafe case limits before inference", async () => {
  let calls = 0;
  const fixture = engine(async () => {
    calls++;
    return { content: "ok" };
  });
  const base: ChatEvaluationCase = {
    id: "same",
    locale: "en",
    messages: [{ role: "user", content: "hello" }],
  };
  const invalidCases: ChatEvaluationCase[][] = [
    [base, { ...base }],
    [{ ...base, id: "bad id" }],
    [{ ...base, maxOutputChars: 0 }],
    [{ ...base, requiredTerms: ["x".repeat(129)] }],
    Array.from({ length: 101 }, (_, index) => ({ ...base, id: `case-${index}` })),
  ];
  for (const invalid of invalidCases) {
    let rejected = false;
    try { await evaluateChatEngine(fixture, invalid); } catch { rejected = true; }
    if (!rejected) throw new Error("Invalid benchmark input was accepted");
  }
  if (calls !== 0) throw new Error("Inference ran before invalid cases were rejected");
});
