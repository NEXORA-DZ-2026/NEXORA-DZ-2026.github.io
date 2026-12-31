import { createNexoraChatWorker, type LocalChatEngine } from "./worker.ts";

const TOKEN = "nexora-private-worker-test-token-0001";

function makeEngine(overrides: Partial<LocalChatEngine> = {}): LocalChatEngine {
  return {
    modelKey: "nexora-chat-baseline",
    isReady: async () => true,
    generate: async () => ({ content: "مرحبا بك في NEXORA", promptTokens: 3, completionTokens: 5 }),
    ...overrides,
  };
}

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`http://127.0.0.1${path}`, init);
}

Deno.test("liveness endpoint reports process status", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const response = await handler(request("/health/live"));
  if (response.status !== 200) throw new Error("Liveness should return 200");
  const body = await response.json();
  if (body.status !== "alive") throw new Error("Unexpected liveness payload");
});

Deno.test("readiness stays false until local model is ready", async () => {
  const handler = createNexoraChatWorker({
    bearerToken: TOKEN,
    engine: makeEngine({ isReady: async () => false }),
  });
  const response = await handler(request("/health/ready"));
  if (response.status !== 503) throw new Error("Unloaded model must not be ready");
  const readyHandler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const ready = await readyHandler(request("/health/ready"));
  const readyBody = await ready.json();
  if (readyBody.model_key !== undefined) throw new Error("Readiness endpoint must not disclose internal model keys");
});

Deno.test("chat endpoint rejects missing or incorrect worker credentials", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "hi" }] }),
  }));
  if (response.status !== 401) throw new Error("Unauthenticated worker request was accepted");
});

Deno.test("chat endpoint accepts a valid private request and normalizes usage", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "مرحبا" }] }),
  }));
  if (response.status !== 200) throw new Error("Valid request failed");
  const body = await response.json();
  if (body.choices?.[0]?.message?.content !== "مرحبا بك في NEXORA") throw new Error("Unexpected generated content");
  if (body.usage?.total_tokens !== 8) throw new Error("Token usage was not normalized");
});

Deno.test("worker rejects unknown models and malformed message sequences", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const headers = { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" };
  const unknown = await handler(request("/v1/chat/completions", {
    method: "POST", headers,
    body: JSON.stringify({ model: "unapproved-model", messages: [{ role: "user", content: "hi" }] }),
  }));
  if (unknown.status !== 404) throw new Error("Unknown model was accepted");
  const invalid = await handler(request("/v1/chat/completions", {
    method: "POST", headers,
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "assistant", content: "not a user turn" }] }),
  }));
  if (invalid.status !== 400) throw new Error("Invalid message sequence was accepted");
});

Deno.test("worker rejects oversized request bodies", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine(), maxBodyBytes: 256 });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "x".repeat(500) }] }),
  }));
  if (response.status !== 413) throw new Error("Oversized request was accepted");
});

Deno.test("worker rejects unsupported paths and methods", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const missing = await handler(request("/v1/unknown"));
  if (missing.status !== 404) throw new Error("Unknown path must return 404");
  const wrongMethod = await handler(request("/v1/chat/completions", { method: "GET" }));
  if (wrongMethod.status !== 405) throw new Error("GET must not invoke chat generation");
});

Deno.test("worker rejects malformed JSON and empty message content", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const headers = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };
  const malformed = await handler(request("/v1/chat/completions", { method: "POST", headers, body: "{" }));
  if (malformed.status !== 400) throw new Error("Malformed JSON must return 400");
  const empty = await handler(request("/v1/chat/completions", {
    method: "POST", headers,
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "" }] }),
  }));
  if (empty.status !== 400) throw new Error("Empty message content must return 400");
});

Deno.test("worker enforces concurrency limit", async () => {
  let release: (() => void) | undefined;
  const engine = makeEngine({ generate: async () => { await new Promise<void>(resolve => { release = resolve; }); return { content: "ok" }; } });
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine, maxConcurrent: 1 });
  const headers = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };
  const body = JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "hi" }] });
  const first = handler(request("/v1/chat/completions", { method: "POST", headers, body }));
  await Promise.resolve(); await Promise.resolve();
  const second = await handler(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (second.status !== 503) throw new Error("Worker must reject requests over concurrency limit");
  if (release) release();
  const firstResponse = await first;
  if (firstResponse.status !== 200) throw new Error("First request should complete successfully");
});

Deno.test("timed-out inference keeps its concurrency slot until the engine settles", async () => {
  let release: (() => void) | undefined;
  let observedSignal: AbortSignal | undefined;
  let generationCalls = 0;
  const engine = makeEngine({
    generate: async ({ signal }) => {
      generationCalls++;
      if (generationCalls > 1) return { content: "capacity recovered" };
      observedSignal = signal;
      await new Promise<void>(resolve => { release = resolve; });
      return { content: "released" };
    },
  });
  const handler = createNexoraChatWorker({
    bearerToken: TOKEN,
    engine,
    maxConcurrent: 1,
    inferenceTimeoutMs: 1_000,
  });
  const headers = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };
  const body = JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "timeout test" }] });
  const first = await handler(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (first.status !== 503) throw new Error("Timed-out inference must return 503");
  if (!observedSignal?.aborted) throw new Error("Timeout must abort the engine signal");

  const blocked = await handler(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (blocked.status !== 503) throw new Error("Unsettled timed-out inference must retain its capacity slot");

  release?.();
  await new Promise(resolve => setTimeout(resolve, 0));
  const recovered = await handler(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (recovered.status !== 200) throw new Error("Capacity should recover after the engine actually settles");
});

Deno.test("worker requires JSON content type", async () => {
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine() });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + TOKEN, "content-type": "text/plain" },
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "hi" }] }),
  }));
  if (response.status !== 415) throw new Error("Non-JSON request must be rejected");
});

Deno.test("worker rejects oversized engine output and invalid usage metadata", async () => {
  const headers = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };
  const body = JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "hi" }] });
  const oversized = createNexoraChatWorker({
    bearerToken: TOKEN, maxOutputChars: 3,
    engine: makeEngine({ generate: async () => ({ content: "too long" }) }),
  });
  const oversizedResponse = await oversized(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (oversizedResponse.status !== 502) throw new Error("Oversized engine output must be rejected");
  const invalidUsage = createNexoraChatWorker({
    bearerToken: TOKEN,
    engine: makeEngine({ generate: async () => ({ content: "ok", promptTokens: -1, completionTokens: 2 }) }),
  });
  const usageResponse = await invalidUsage(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (usageResponse.status !== 502) throw new Error("Invalid token usage metadata must be rejected");
});

Deno.test("worker fails closed when the local engine is unavailable or throws", async () => {
  const headers = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };
  const body = JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "hello" }] });
  const notReady = createNexoraChatWorker({
    bearerToken: TOKEN,
    engine: makeEngine({ isReady: async () => false }),
  });
  const unavailable = await notReady(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (unavailable.status !== 503) throw new Error("Unavailable local engine must fail closed");
  const broken = createNexoraChatWorker({
    bearerToken: TOKEN,
    engine: makeEngine({ generate: async () => { throw new Error("private internal detail"); } }),
  });
  const failed = await broken(request("/v1/chat/completions", { method: "POST", headers, body }));
  if (failed.status !== 503) throw new Error("Engine failure must return a retryable service error");
  const payload = await failed.text();
  if (payload.includes("private internal detail")) throw new Error("Internal engine error leaked to client");
});

Deno.test("worker rejects unsafe output, concurrency and timeout configuration", () => {
  for (const config of [
    { maxOutputChars: 0 },
    { maxOutputChars: 128001 },
    { maxConcurrent: 0 },
    { maxConcurrent: 65 },
    { inferenceTimeoutMs: 999 },
    { inferenceTimeoutMs: 300001 },
  ]) {
    let rejected = false;
    try { createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine(), ...config }); }
    catch { rejected = true; }
    if (!rejected) throw new Error("Unsafe worker runtime configuration was accepted");
  }
});

Deno.test("worker rejects unsafe resource limit configuration", () => {
  for (const config of [
    { maxBodyBytes: 0 },
    { maxBodyBytes: 11 * 1024 * 1024 },
    { maxMessages: 0 },
    { maxMessages: 101 },
    { maxMessageChars: 0 },
    { maxMessageChars: 32001 },
  ]) {
    let rejected = false;
    try { createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine(), ...config }); }
    catch { rejected = true; }
    if (!rejected) throw new Error("Unsafe worker limit configuration was accepted");
  }
});
