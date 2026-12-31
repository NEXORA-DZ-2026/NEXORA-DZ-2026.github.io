import {
  authorizeCapability,
  CAPABILITIES,
  isCapability,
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
