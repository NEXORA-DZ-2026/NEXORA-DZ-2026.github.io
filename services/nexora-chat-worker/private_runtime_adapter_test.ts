import { createPrivateRuntimeChatEngine } from "./private_runtime_adapter.ts";

const TOKEN = "nexora-private-runtime-test-token-0001";
const SHA = "a".repeat(64);

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}
function readyPayload(sha = SHA) {
  return { status: "ready", artifact_loaded: true, artifact_verified: true, artifact_sha256: sha };
}

Deno.test("private adapter requires exact verified local artifact before readiness", async () => {
  const cases = [
    readyPayload(),
    { status: "ready", artifact_loaded: true, artifact_verified: false, artifact_sha256: SHA },
    { status: "ready", artifact_loaded: false, artifact_verified: true, artifact_sha256: SHA },
    readyPayload("b".repeat(64)),
    { status: "ok", artifact_loaded: true, artifact_verified: true, artifact_sha256: SHA },
  ];
  for (let i = 0; i < cases.length; i++) {
    const engine = createPrivateRuntimeChatEngine({
      baseUrl: "http://127.0.0.1:8080", bearerToken: TOKEN, modelKey: "nexora-chat-baseline", modelSha256: SHA,
      fetcher: async () => response(cases[i]),
    });
    const actual = await engine.isReady();
    if (actual !== (i === 0)) throw new Error("Runtime readiness did not enforce exact artifact verification");
  }
});

Deno.test("private adapter uses fixed private routes, bearer auth and fixed model key", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const engine = createPrivateRuntimeChatEngine({
    baseUrl: "http://127.0.0.1:8080",
    bearerToken: TOKEN,
    modelKey: "nexora-chat-baseline",
    modelSha256: SHA,
    fetcher: async (input, init) => {
      calls.push({ url: String(input), init });
      if (init?.method === "GET") return response(readyPayload());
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

Deno.test("private adapter rejects unsafe URLs, weak tokens and unpinned artifacts", () => {
  for (const config of [
    { baseUrl: "http://example.com", bearerToken: TOKEN, modelSha256: SHA },
    { baseUrl: "https://example.com/path?token=x", bearerToken: TOKEN, modelSha256: SHA },
    { baseUrl: "https://example.com", bearerToken: "short", modelSha256: SHA },
    { baseUrl: "http://localhost:8080", bearerToken: TOKEN, modelSha256: "not-a-checksum" },
  ]) {
    let rejected = false;
    try { createPrivateRuntimeChatEngine({ ...config, modelKey: "fixed" }); } catch { rejected = true; }
    if (!rejected) throw new Error("Unsafe adapter configuration was accepted");
  }
});

Deno.test("private adapter fails closed on malformed and oversized responses", async () => {
  const malformed = createPrivateRuntimeChatEngine({
    baseUrl: "http://localhost:8080", bearerToken: TOKEN, modelKey: "fixed", modelSha256: SHA,
    fetcher: async () => new Response("not-json", { status: 200 }),
  });
  let rejected = false;
  try { await malformed.generate({ messages: [{ role: "user", content: "x" }], temperature: 0, maxTokens: 10, signal: new AbortController().signal }); }
  catch { rejected = true; }
  if (!rejected) throw new Error("Malformed runtime response was accepted");

  const oversized = createPrivateRuntimeChatEngine({
    baseUrl: "http://localhost:8080", bearerToken: TOKEN, modelKey: "fixed", modelSha256: SHA, maxResponseBytes: 1024,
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
    baseUrl: "http://127.0.0.1:8080", bearerToken: TOKEN, modelKey: "fixed", modelSha256: SHA,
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

Deno.test("private adapter enforces byte limits while streaming unknown-length responses", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(700));
      controller.enqueue(new Uint8Array(700));
    },
    cancel() { cancelled = true; },
  });
  const engine = createPrivateRuntimeChatEngine({
    baseUrl: "http://127.0.0.1:8080",
    bearerToken: TOKEN,
    modelKey: "fixed",
    modelSha256: SHA,
    maxResponseBytes: 1024,
    fetcher: async () => new Response(stream, { status: 200, headers: { "content-type": "application/json" } }),
  });
  let rejected = false;
  try {
    await engine.generate({
      messages: [{ role: "user", content: "x" }],
      temperature: 0,
      maxTokens: 10,
      signal: new AbortController().signal,
    });
  } catch { rejected = true; }
  if (!rejected) throw new Error("Unknown-length oversized response was accepted");
  if (!cancelled) throw new Error("Oversized response stream was not cancelled");
});

Deno.test("private adapter requires JSON content type for health and inference", async () => {
  const health = createPrivateRuntimeChatEngine({
    baseUrl: "http://127.0.0.1:8080",
    bearerToken: TOKEN,
    modelKey: "fixed",
    modelSha256: SHA,
    fetcher: async () => new Response(JSON.stringify(readyPayload()), {
      status: 200,
      headers: { "content-type": "text/plain" },
    }),
  });
  if (await health.isReady()) throw new Error("Non-JSON health response was accepted");

  const inference = createPrivateRuntimeChatEngine({
    baseUrl: "http://127.0.0.1:8080",
    bearerToken: TOKEN,
    modelKey: "fixed",
    modelSha256: SHA,
    fetcher: async () => new Response(JSON.stringify({
      choices: [{ message: { content: "unexpected" } }],
    }), { status: 200, headers: { "content-type": "text/plain" } }),
  });
  let rejected = false;
  try {
    await inference.generate({
      messages: [{ role: "user", content: "x" }],
      temperature: 0,
      maxTokens: 10,
      signal: new AbortController().signal,
    });
  } catch { rejected = true; }
  if (!rejected) throw new Error("Non-JSON inference response was accepted");
});
