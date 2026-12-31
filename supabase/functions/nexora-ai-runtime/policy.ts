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
