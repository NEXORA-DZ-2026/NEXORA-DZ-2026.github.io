import { validateChatMessages } from "./policy.ts";

export type PrivateChatGatewayRequest = {
  contract_version: "1";
  capability: "chat.generate";
  input: { messages: Array<{ role: "user" | "assistant"; content: string }> };
};

/**
 * Translate the current browser contract ({ messages }) into the private
 * gateway contract. Unknown keys are rejected so clients cannot smuggle
 * model/provider/runtime configuration through the compatibility layer.
 */
export function adaptLegacyChatRequest(value: unknown): PrivateChatGatewayRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => key !== "messages")) return null;
  const messages = validateChatMessages({ messages: body.messages });
  if (!messages) return null;
  return {
    contract_version: "1",
    capability: "chat.generate",
    input: {
      messages: messages.map((message) => ({
        role: message.role as "user" | "assistant",
        content: message.content,
      })),
    },
  };
}

/** Translate only a successful private chat result to the legacy { reply } shape. */
export function adaptPrivateChatResponse(value: unknown): { reply: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (body.contract_version !== "1" || body.status !== "succeeded" || body.capability !== "chat.generate") return null;
  const output = body.output;
  if (!output || typeof output !== "object" || Array.isArray(output)) return null;
  const reply = (output as Record<string, unknown>).text;
  if (typeof reply !== "string" || !reply.trim()) return null;
  return { reply: reply.trim() };
}
