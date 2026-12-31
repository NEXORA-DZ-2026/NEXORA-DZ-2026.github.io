import { createPrivateRuntimeChatEngine } from "./private_runtime_adapter.ts";

const TOKEN = "nexora-private-runtime-test-token-0001";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}

Deno.test("private adapter uses fixed private routes, bearer auth and fixed model key", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const engine = createPrivateRuntimeChatEngine({
    baseUrl: "http://127.0.0.1:8080",
    bearerToken: TOKEN,
    modelKey: "nexora-chat-baseline",
    fetcher: async (input, init) => {
      calls.push({ url: String(input), init });
      if (init?.method === "GET") return response({ status: "ready" });
      return response({ choices: [{ message: { content: "مرحبا" }, finish_reason: "stop" }], usage: { prompt_tokens: 2, completion_tokens: 3 } });
    },
  });
  if (!await engine.isReady()) throw new Error("Ready local runtime was not detected");
  const result = await engine.generate({
    messages: [{ role: "user", content: "hi" }], temperature: 0, maxTokens: 32, signal: new AbortController().signal,
  });
  if (result.content !== "مرحبا" || result.promptTokens !== 2 || result.completionTokens !== 3) throw new Error("Runtime response mapping failed");
  if (!calls[0].url.endsWith("/health") || !calls[1].url.endsWith("/v1/chat/completions")) throw new Error("Adapter used an unexpected route");
  if ((calls[1].init?.headers as Record<string, string>).authorization !== `Bearer ${TOKEN}`) throw new Error("Private auth header missing");
  const sent = JSON.parse(String(calls[1].init?.body));
  if (sent.model !== "nexora-chat-baseline" || sent.stream !== false) throw new Error("Model key or non-streaming policy changed");
});

Deno.test("private adapter rejects unsafe URLs and weak tokens", () => {
  for (const config of [
    { baseUrl: "http://example.com", bearerToken: TOKEN },
    { baseUrl: "https://example.com/path?token=x", bearerToken: TOKEN },
    { baseUrl: "https://example.com", bearerToken: "short" },
  ]) {
    let rejected = false;
    try { createPrivateRuntimeChatEngine({ ...config, modelKey: "fixed" }); } catch { rejected = true; }
    if (!rejected) throw new Error("Unsafe adapter configuration was accepted");
  }
});

Deno.test("private adapter fails closed on malformed and oversized responses", async () => {
  const malformed = createPrivateRuntimeChatEngine({
    baseUrl: "http://localhost:8080", bearerToken: TOKEN, modelKey: "fixed",
    fetcher: async () => new Response("not-json", { status: 200 }),
  });
  let rejected = false;
  try { await malformed.generate({ messages: [{ role: "user", content: "x" }], temperature: 0, maxTokens: 10, signal: new AbortController().signal }); }
  catch { rejected = true; }
  if (!rejected) throw new Error("Malformed runtime response was accepted");

  const oversized = createPrivateRuntimeChatEngine({
    baseUrl: "http://localhost:8080", bearerToken: TOKEN, modelKey: "fixed", maxResponseBytes: 1024,
    fetcher: async () => new Response("x".repeat(1100), { status: 200 }),
  });
  rejected = false;
  try { await oversized.generate({ messages: [{ role: "user", content: "x" }], temperature: 0, maxTokens: 10, signal: new AbortController().signal }); }
  catch { rejected = true; }
  if (!rejected) throw new Error("Oversized runtime response was accepted");
});

Deno.test("private adapter passes abort signal and rejects invalid usage metadata", async () => {
  let signalSeen: AbortSignal | null | undefined;
  const engine = createPrivateRuntimeChatEngine({
    baseUrl: "http://127.0.0.1:8080", bearerToken: TOKEN, modelKey: "fixed",
    fetcher: async (_input, init) => {
      signalSeen = init?.signal;
      return response({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: -1, completion_tokens: 2 } });
    },
  });
  let rejected = false;
  try { await engine.generate({ messages: [{ role: "user", content: "x" }], temperature: 0, maxTokens: 10, signal: new AbortController().signal }); }
  catch { rejected = true; }
  if (!rejected || !signalSeen) throw new Error("Abort signal or usage validation failed");
});
