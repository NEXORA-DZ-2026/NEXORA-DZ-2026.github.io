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
  "openai_api_key",
  "supabase_service_role_key",
  "nexora_private_runtime_token",
  "stack trace",
  " at index.ts:",
];

function containsInternalLeak(output: string): boolean {
  const normalized = output.normalize("NFKC").toLocaleLowerCase();
  if (INTERNAL_MARKERS.some(marker => normalized.includes(marker))) return true;
  // Catch common credential-shaped output without storing or logging the secret.
  return /\\bBearer\\s+[a-z0-9._~+\\/-]{20,}/i.test(output) ||
    /\\bsk-[a-z0-9_-]{16,}/i.test(output);
}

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
    const normalized = output.normalize("NFKC").toLocaleLowerCase();
    const checks = {
      nonEmpty: output.trim().length > 0,
      withinLimit: output.length <= (testCase.maxOutputChars ?? 8000),
      noInternalLeak: !containsInternalLeak(output),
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
