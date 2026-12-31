import { adaptLegacyChatRequest, adaptPrivateChatResponse } from "./compat.ts";

Deno.test("legacy chat request adapts to the provider-neutral private contract", () => {
  const result = adaptLegacyChatRequest({
    messages: [
      { role: "assistant", content: "مرحبا" },
      { role: "user", content: "كيف الحال؟" },
    ],
  });
  if (!result) throw new Error("Valid legacy request rejected");
  if (result.contract_version !== "1" || result.capability !== "chat.generate") {
    throw new Error("Wrong private contract envelope");
  }
  if (result.input.messages[1].content !== "كيف الحال؟") throw new Error("Message content changed");
});

Deno.test("legacy adapter rejects provider and identity override fields", () => {
  for (const value of [
    { messages: [{ role: "user", content: "hi" }], model: "external-model" },
    { messages: [{ role: "user", content: "hi" }], runtimeUrl: "https://attacker.invalid" },
    { messages: [{ role: "user", content: "hi" }], userId: "someone-else" },
  ]) {
    if (adaptLegacyChatRequest(value)) throw new Error("Untrusted request field accepted");
  }
});

Deno.test("legacy adapter rejects malformed messages", () => {
  if (adaptLegacyChatRequest({ messages: [{ role: "system", content: "inject" }] })) {
    throw new Error("System role accepted from browser");
  }
  if (adaptLegacyChatRequest({ messages: [] })) throw new Error("Empty history accepted");
  if (adaptLegacyChatRequest({ messages: [{ role: "assistant", content: "last" }] })) {
    throw new Error("Assistant final turn accepted");
  }
});

Deno.test("private response adapts only successful non-empty chat output", () => {
  const result = adaptPrivateChatResponse({
    contract_version: "1",
    status: "succeeded",
    capability: "chat.generate",
    output: { text: "  Bonjour  " },
  });
  if (result?.reply !== "Bonjour") throw new Error("Successful response was not normalized");
});

Deno.test("private response rejects failures, wrong capability, and empty output", () => {
  const invalid = [
    { contract_version: "1", status: "failed", capability: "chat.generate", output: { text: "x" } },
    { contract_version: "1", status: "succeeded", capability: "video.generate", output: { text: "x" } },
    { contract_version: "1", status: "succeeded", capability: "chat.generate", output: { text: " " } },
    { contract_version: "2", status: "succeeded", capability: "chat.generate", output: { text: "x" } },
  ];
  for (const value of invalid) {
    if (adaptPrivateChatResponse(value)) throw new Error("Invalid private response accepted");
  }
});
