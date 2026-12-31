export const OWNER_ID = "3ec455f7-810c-42db-a51c-534393ba2856";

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

export function authorizeCapability(userId: string, capability: Capability): boolean {
  if (capability === "video.generate") return userId === OWNER_ID;
  return true;
}

export function sanitizeMetadata(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const json = JSON.stringify(value);
  if (json.length > 4_000) return null;
  return value as Record<string, unknown>;
}
