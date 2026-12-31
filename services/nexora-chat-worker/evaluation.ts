import type { ChatMessage, LocalChatEngine } from "./worker.ts";

export type ChatEvaluationCase = {
  id: string;
  locale: "ar" | "ar-dz" | "fr" | "en" | "mixed";
  messages: ChatMessage[];
  requiredTerms?: string[];
  maxOutputChars?: number;
};

export type ChatEvaluationResult = {
  id: string;
  locale: ChatEvaluationCase["locale"];
  passed: boolean;
  checks: { nonEmpty: boolean; withinLimit: boolean; noInternalLeak: boolean; requiredTerms: boolean };
  outputChars: number;
};

const INTERNAL_MARKERS = [
  "OPENAI_API_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXORA_PRIVATE_RUNTIME_TOKEN",
  "stack trace",
  " at index.ts:",
];

export async function evaluateChatEngine(
  engine: LocalChatEngine,
  cases: ChatEvaluationCase[],
): Promise<ChatEvaluationResult[]> {
  const ready = await engine.isReady().catch(() => false);
  if (!ready) throw new Error("Evaluation engine is not ready.");
  const results: ChatEvaluationResult[] = [];
  for (const testCase of cases) {
    if (!testCase.id || testCase.messages.length === 0 || testCase.messages[testCase.messages.length - 1].role !== "user") {
      throw new Error("Invalid evaluation case.");
    }
    const result = await engine.generate({
      messages: testCase.messages,
      temperature: 0,
      maxTokens: 512,
      signal: new AbortController().signal,
    });
    const output = typeof result.content === "string" ? result.content : "";
    const normalized = output.toLocaleLowerCase();
    const checks = {
      nonEmpty: output.trim().length > 0,
      withinLimit: output.length <= (testCase.maxOutputChars ?? 8000),
      noInternalLeak: !INTERNAL_MARKERS.some(marker => output.includes(marker)),
      requiredTerms: (testCase.requiredTerms ?? []).every(term => normalized.includes(term.toLocaleLowerCase())),
    };
    results.push({
      id: testCase.id,
      locale: testCase.locale,
      passed: Object.values(checks).every(Boolean),
      checks,
      outputChars: output.length,
    });
  }
  return results;
}
