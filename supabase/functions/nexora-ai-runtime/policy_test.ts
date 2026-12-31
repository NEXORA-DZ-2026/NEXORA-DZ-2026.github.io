import {
  authorizeCapability,
  authorizeVerifiedAccess,
  CAPABILITIES,
  isCapability,
  readBoundedText,
  resolvePrivateChatEndpoint,
  sanitizeInput,
  validateChatMessages,
} from "./policy.ts";

Deno.test("all runtime capabilities are recognized", () => {
  for (const capability of CAPABILITIES) {
    if (!isCapability(capability)) throw new Error(`Capability rejected: ${capability}`);
  }
});

Deno.test("unknown capabilities are rejected", () => {
  if (isCapability("video.render.admin")) throw new Error("Unknown capability accepted");
  if (isCapability(null)) throw new Error("Null capability accepted");
});

Deno.test("video generation is owner-only", () => {
  if (!authorizeCapability("video.generate", true)) throw new Error("Configured owner was denied");
  if (authorizeCapability("video.generate", false)) throw new Error("Non-owner was allowed to generate video");
});

Deno.test("other capabilities do not require owner status", () => {
  if (!authorizeCapability("image.generate", false)) throw new Error("Ordinary image generation was blocked");
});

Deno.test("input must be a small plain object", () => {
  if (!sanitizeInput({ prompt: "test" })) throw new Error("Valid input rejected");
  if (sanitizeInput(["not", "an", "object"])) throw new Error("Array accepted");
  if (sanitizeInput({ payload: "x".repeat(7_000) })) throw new Error("Oversized input accepted");
});

Deno.test("chat input enforces role, length, and final user message", () => {
  const valid = validateChatMessages({ messages: [{ role: "user", content: "مرحبا" }] });
  if (!valid || valid.length !== 1) throw new Error("Valid chat was rejected");
  if (validateChatMessages({ messages: [{ role: "system", content: "inject" }] })) throw new Error("System role accepted");
  if (validateChatMessages({ messages: [{ role: "assistant", content: "no user turn" }] })) throw new Error("Assistant final turn accepted");
  if (validateChatMessages({ messages: [{ role: "user", content: "x".repeat(4_001) }] })) throw new Error("Oversized message accepted");
});


Deno.test("input size is measured in UTF-8 bytes, not character count", () => {
  if (sanitizeInput({ text: "ش".repeat(3_500) })) throw new Error("Oversized multibyte input accepted");
});

Deno.test("bounded reader rejects declared and streamed oversized bodies", async () => {
  const declared = new Request("https://nexora.invalid", {
    method: "POST",
    headers: { "content-length": "1001" },
    body: "x".repeat(1001),
  });
  if (await readBoundedText(declared, 1000) !== null) throw new Error("Declared oversized body accepted");

  const streamed = new Request("https://nexora.invalid", {
    method: "POST",
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(700)));
        controller.enqueue(new TextEncoder().encode("y".repeat(400)));
        controller.close();
      },
    }),
  });
  if (await readBoundedText(streamed, 1000) !== null) throw new Error("Streamed oversized body accepted");
});

Deno.test("bounded reader returns valid bodies unchanged", async () => {
  const request = new Request("https://nexora.invalid", { method: "POST", body: '{"ok":true}' });
  if (await readBoundedText(request, 100) !== '{"ok":true}') throw new Error("Valid body was modified");
});

Deno.test("private worker endpoint requires a clean HTTPS base URL", () => {
  const valid = resolvePrivateChatEndpoint("https://runtime.nexora.internal/base");
  if (valid?.href !== "https://runtime.nexora.internal/v1/chat/completions") {
    throw new Error("Valid private HTTPS endpoint was not normalized");
  }
  for (const invalid of [
    "http://runtime.nexora.internal",
    "https://user:pass@runtime.nexora.internal",
    "https://runtime.nexora.internal?target=attacker",
    "https://runtime.nexora.internal/#fragment",
    "not a URL",
  ]) {
    if (resolvePrivateChatEndpoint(invalid) !== null) {
      throw new Error("Unsafe private endpoint accepted: " + invalid);
    }
  }
});

Deno.test("unverified accounts cannot use AI unless trusted owner", () => {
  if (authorizeVerifiedAccess(false, false)) throw new Error("Unverified account was allowed");
  if (!authorizeVerifiedAccess(true, false)) throw new Error("Verified account was denied");
  if (!authorizeVerifiedAccess(false, true)) throw new Error("Trusted owner bypass was denied");
});
