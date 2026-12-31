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
  if (new TextEncoder().encode(json).byteLength > 6_000) return null;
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


/** Read request bodies with a hard streaming byte limit to avoid unbounded buffering. */
export async function readBoundedText(request: Request, limit: number): Promise<string | null> {
  if (!Number.isInteger(limit) || limit < 1) throw new Error("Invalid body limit");
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

/** Resolve the server-configured private worker endpoint without accepting URL tricks. */
export function resolvePrivateChatEndpoint(rawUrl: string): URL | null {
  try {
    const base = new URL(rawUrl);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) return null;
    return new URL("/v1/chat/completions", base);
  } catch {
    return null;
  }
}

/** Normal AI access requires a verified account; the trusted owner is exempt. */
export function authorizeVerifiedAccess(isVerified: boolean, isOwner: boolean): boolean {
  return isVerified || isOwner;
}
