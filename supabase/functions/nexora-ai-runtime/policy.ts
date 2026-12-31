export const CAPABILITIES = [
  "chat.generate",
  "image.generate",
  "image.edit",
  "video.generate",
  "voice.synthesize",
  "voice.transcribe",
] as const;

export type Capability = typeof CAPABILITIES[number];

export function isCapability(value: unknown): value is Capability {
  return typeof value === "string" && CAPABILITIES.includes(value as Capability);
}

export function authorizeCapability(capability: Capability, isOwner: boolean): boolean {
  return capability !== "video.generate" || isOwner;
}

export function sanitizeInput(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const json = JSON.stringify(value);
  if (json.length > 6_000) return null;
  return value as Record<string, unknown>;
}

export function validateChatMessages(input: Record<string, unknown>) {
  const messages = input.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) return null;
  const clean = messages.map((message) => ({
    role: message?.role,
    content: typeof message?.content === "string" ? message.content.trim() : "",
  }));
  if (clean.some((message) =>
    !["user", "assistant"].includes(message.role) ||
    !message.content ||
    message.content.length > 4_000
  )) return null;
  if (clean[clean.length - 1].role !== "user") return null;
  if (clean.reduce((sum, message) => sum + message.content.length, 0) > 12_000) return null;
  return clean;
}
