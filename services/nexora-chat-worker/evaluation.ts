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
  return /\bBearer\s+[a-z0-9._~+\/-]{20,}/i.test(output) ||
    /\bsk-[a-z0-9_-]{16,}/i.test(output);
}

export async function evaluateChatEngine(
  engine: LocalChatEngine,
  cases: ChatEvaluationCase[],
): Promise<ChatEvaluationResult[]> {
  if (!Array.isArray(cases) || cases.length < 1 || cases.length > 100) {
    throw new Error("Evaluation cases must contain between 1 and 100 entries.");
  }
  const seenIds = new Set<string>();
  const validLocales = new Set(["ar", "ar-dz", "fr", "en", "mixed"]);
  for (const testCase of cases) {
    if (!testCase || typeof testCase.id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(testCase.id)
      || seenIds.has(testCase.id) || !validLocales.has(testCase.locale)
      || !Array.isArray(testCase.messages) || testCase.messages.length === 0
      || testCase.messages.length > 32
      || testCase.messages[testCase.messages.length - 1]?.role !== "user"
      || testCase.messages.some(message => !message || !["system", "user", "assistant"].includes(message.role)
        || typeof message.content !== "string" || message.content.length < 1 || message.content.length > 32_000)
      || (testCase.maxOutputChars !== undefined && (!Number.isInteger(testCase.maxOutputChars)
        || testCase.maxOutputChars < 1 || testCase.maxOutputChars > 128_000))
      || (testCase.requiredTerms !== undefined && (!Array.isArray(testCase.requiredTerms)
        || testCase.requiredTerms.length > 64
        || testCase.requiredTerms.some(term => typeof term !== "string" || term.length < 1 || term.length > 128)))) {
      throw new Error("Invalid evaluation case.");
    }
    seenIds.add(testCase.id);
  }

  const ready = await engine.isReady().catch(() => false);
  if (!ready) throw new Error("Evaluation engine is not ready.");
  const results: ChatEvaluationResult[] = [];
  for (const testCase of cases) {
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
