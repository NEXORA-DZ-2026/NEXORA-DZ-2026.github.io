/** NEXORA-owned, provider-neutral API contracts. No network or vendor SDK dependencies. */
export const API_CONTRACT_VERSION = "1" as const;
export type Capability = "chat.generate" | "image.generate" | "image.edit" | "video.generate" | "voice.synthesize" | "voice.transcribe";
export type JobState = "accepted" | "queued" | "running" | "succeeded" | "failed" | "cancelled";
export type Principal = Readonly<{ userId: string; roles: readonly string[] }>;
export type RequestContext = Readonly<{ requestId: string; contractVersion: typeof API_CONTRACT_VERSION; principal: Principal }>;
export type ApiErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "INVALID_ARGUMENT" | "QUOTA_EXCEEDED" | "NOT_IMPLEMENTED" | "UNAVAILABLE" | "INTERNAL";
export type ApiError = Readonly<{ code: ApiErrorCode; message: string; retryable: boolean; requestId: string }>;
export type ChatGenerateInput = Readonly<{ capability: "chat.generate"; conversationId?: string; messages: readonly Readonly<{ role: "system" | "user" | "assistant"; content: string }>[]; maxOutputTokens?: number }>;
export type MediaGenerateInput = Readonly<{ capability: Exclude<Capability, "chat.generate">; prompt?: string; sourceObjectId?: string; options?: Readonly<Record<string, string | number | boolean>> }>;
export type GenerateInput = ChatGenerateInput | MediaGenerateInput;
export type JobReceipt = Readonly<{ jobId: string; state: JobState; capability: Capability; createdAt: string; requestId: string }>;
export interface IdentityPort { authenticate(authorization: string): Promise<Principal | null>; }
export interface AuthorizationPort { assertAllowed(principal: Principal, capability: Capability): Promise<void>; }
export interface QuotaPort { reserve(principal: Principal, capability: Capability, requestId: string): Promise<void>; }
export interface JobRepositoryPort {
  create(context: RequestContext, input: GenerateInput): Promise<JobReceipt>;
  get(context: RequestContext, jobId: string): Promise<JobReceipt | null>;
  cancel(context: RequestContext, jobId: string): Promise<JobReceipt>;
}
export interface ObjectStoragePort {
  createUpload(context: RequestContext, contentType: string, maxBytes: number): Promise<{ objectId: string; uploadUrl: string; expiresAt: string }>;
  createDownload(context: RequestContext, objectId: string): Promise<{ downloadUrl: string; expiresAt: string }>;
}
export interface CapabilityWorkerPort {
  health(): Promise<{ ready: boolean; workerVersion: string; capabilities: readonly Capability[] }>;
}
export interface AuditPort {
  record(event: Readonly<{ requestId: string; actorId: string; action: string; outcome: "allowed" | "denied" | "completed" | "failed"; occurredAt: string }>): Promise<void>;
}
const CAPABILITIES = new Set<Capability>(["chat.generate","image.generate","image.edit","video.generate","voice.synthesize","voice.transcribe"]);
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/;
export function isCapability(value: unknown): value is Capability { return typeof value === "string" && CAPABILITIES.has(value as Capability); }
export function validateGenerateInput(value: unknown): value is GenerateInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  if (!isCapability(input.capability)) return false;
  if (input.capability === "chat.generate") {
    const allowed = new Set(["capability", "conversationId", "messages", "maxOutputTokens"]);
    if (Object.keys(input).some(key => !allowed.has(key))) return false;
    if (!Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > 100) return false;
    if (input.messages.some(m => !m || typeof m !== "object" || Array.isArray(m) ||
      Object.keys(m as Record<string, unknown>).some(key => !["role", "content"].includes(key)) ||
      !["system", "user", "assistant"].includes(String((m as Record<string, unknown>).role)) ||
      typeof (m as Record<string, unknown>).content !== "string" ||
      ((m as Record<string, unknown>).content as string).trim().length < 1 ||
      ((m as Record<string, unknown>).content as string).length > 32000)) return false;
    if (input.maxOutputTokens !== undefined && (!Number.isInteger(input.maxOutputTokens) || (input.maxOutputTokens as number) < 1 || (input.maxOutputTokens as number) > 8192)) return false;
    return input.conversationId === undefined || (typeof input.conversationId === "string" && ID_RE.test(input.conversationId));
  }
  const allowed = new Set(["capability", "prompt", "sourceObjectId", "options"]);
  if (Object.keys(input).some(key => !allowed.has(key))) return false;
  if (input.prompt !== undefined && (typeof input.prompt !== "string" || input.prompt.trim().length < 1 || input.prompt.length > 8000)) return false;
  if (input.sourceObjectId !== undefined && (typeof input.sourceObjectId !== "string" || !ID_RE.test(input.sourceObjectId))) return false;
  if (input.options !== undefined) {
    if (!input.options || typeof input.options !== "object" || Array.isArray(input.options)) return false;
    const options = input.options as Record<string, unknown>;
    if (Object.keys(options).length > 32 || Object.entries(options).some(([key, v]) =>
      !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key) ||
      !["string", "number", "boolean"].includes(typeof v) ||
      (typeof v === "number" && !Number.isFinite(v)) ||
      (typeof v === "string" && v.length > 256))) return false;
  }
  switch (input.capability) {
    case "image.generate":
    case "video.generate":
    case "voice.synthesize":
      return typeof input.prompt === "string" && input.prompt.trim().length > 0;
    case "image.edit":
      return typeof input.prompt === "string" && input.prompt.trim().length > 0 &&
        typeof input.sourceObjectId === "string" && ID_RE.test(input.sourceObjectId);
    case "voice.transcribe":
      return typeof input.sourceObjectId === "string" && ID_RE.test(input.sourceObjectId);
    default:
      return false;
  }
}
export function mayUseVideoCapability(principal: Principal, capability: Capability): boolean {
  return capability !== "video.generate" || principal.roles.includes("owner");
}
