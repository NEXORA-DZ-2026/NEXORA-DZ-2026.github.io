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
  const handler = createNexoraChatWorker({ bearerToken: TOKEN, engine: makeEngine(), maxBodyBytes: 128 });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "nexora-chat-baseline", messages: [{ role: "user", content: "x".repeat(500) }] }),
  }));
  if (response.status !== 413) throw new Error("Oversized request was accepted");
});
