/**
 * NEXORA private chat inference worker — transport and policy boundary.
 *
 * This module deliberately contains no model implementation and no external
 * provider fallback. Inject a locally hosted inference engine at startup.
 * Do not expose this handler directly to browsers or mobile clients.
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatRequest = {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  request_id?: string;
};

export type ChatResult = {
  content: string;
  finishReason?: "stop" | "length";
  promptTokens?: number;
  completionTokens?: number;
};

export interface LocalChatEngine {
  readonly modelKey: string;
  isReady(): Promise<boolean>;
  generate(input: {
    messages: ChatMessage[];
    temperature: number;
    maxTokens: number;
    signal: AbortSignal;
  }): Promise<ChatResult>;
}

export type WorkerConfig = {
  bearerToken: string;
  engine: LocalChatEngine;
  maxBodyBytes?: number;
  maxMessages?: number;
  maxMessageChars?: number;
  maxOutputChars?: number;
  maxConcurrent?: number;
  inferenceTimeoutMs?: number;
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const error = (code: string, message: string, requestId: string, status: number, retryable = false) =>
  json({ error: { code, message, retryable, request_id: requestId } }, status);

function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  const size = Math.max(left.length, right.length);
  for (let i = 0; i < size; i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

async function readBoundedBody(request: Request, limit: number): Promise<string | null> {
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

function parseChatRequest(value: unknown, config: Required<Pick<WorkerConfig, "maxMessages" | "maxMessageChars">>): ChatRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (typeof body.model !== "string" || body.model.length < 1 || body.model.length > 120) return null;
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > config.maxMessages) return null;
  const messages: ChatMessage[] = [];
  for (const item of body.messages) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const message = item as Record<string, unknown>;
    if (!["system", "user", "assistant"].includes(String(message.role))) return null;
    if (typeof message.content !== "string" || message.content.length < 1 || message.content.length > config.maxMessageChars) return null;
    messages.push({ role: message.role as ChatMessage["role"], content: message.content });
  }
  if (messages[messages.length - 1].role !== "user") return null;
  const temperature = body.temperature === undefined ? 0.7 : body.temperature;
  const maxTokens = body.max_tokens === undefined ? 512 : body.max_tokens;
  if (typeof temperature !== "number" || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) return null;
  if (typeof maxTokens !== "number" || !Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 2048) return null;
  return {
    model: body.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    request_id: typeof body.request_id === "string" && body.request_id.length <= 128 ? body.request_id : undefined,
  };
}

export function createNexoraChatWorker(config: WorkerConfig): (request: Request) => Promise<Response> {
  if (!config.bearerToken || config.bearerToken.length < 24) {
    throw new Error("A strong private worker bearer token is required.");
  }
  const maxBodyBytes = config.maxBodyBytes ?? 32 * 1024;
  const limits = {
    maxMessages: config.maxMessages ?? 32,
    maxMessageChars: config.maxMessageChars ?? 8000,
  };
  if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 256 || maxBodyBytes > 10 * 1024 * 1024) {
    throw new Error("maxBodyBytes must be an integer between 256 and 10485760.");
  }
  if (!Number.isInteger(limits.maxMessages) || limits.maxMessages < 1 || limits.maxMessages > 100) {
    throw new Error("maxMessages must be an integer between 1 and 100.");
  }
  if (!Number.isInteger(limits.maxMessageChars) || limits.maxMessageChars < 1 || limits.maxMessageChars > 32000) {
    throw new Error("maxMessageChars must be an integer between 1 and 32000.");
  }
  const maxOutputChars = config.maxOutputChars ?? 32_000;
  if (!Number.isInteger(maxOutputChars) || maxOutputChars < 1 || maxOutputChars > 128_000) {
    throw new Error("maxOutputChars must be an integer between 1 and 128000.");
  }
  const maxConcurrent = config.maxConcurrent ?? 1;
  const inferenceTimeoutMs = config.inferenceTimeoutMs ?? 60_000;
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 64) {
    throw new Error("maxConcurrent must be an integer between 1 and 64.");
  }
  if (!Number.isInteger(inferenceTimeoutMs) || inferenceTimeoutMs < 1_000 || inferenceTimeoutMs > 300_000) {
    throw new Error("inferenceTimeoutMs must be between 1000 and 300000.");
  }
  let activeRequests = 0;

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health/live") {
      return json({ status: "alive", worker: "chat" });
    }
    if (request.method === "GET" && url.pathname === "/health/ready") {
      const ready = await config.engine.isReady().catch(() => false);
      return ready
        ? json({ status: "ready", worker: "chat" })
        : json({ status: "not_ready", worker: "chat" }, 503);
    }
    if (url.pathname !== "/v1/chat/completions") return json({ error: { code: "not_found" } }, 404);
    if (request.method !== "POST") return json({ error: { code: "method_not_allowed" } }, 405);

    const requestId = crypto.randomUUID();
    const contentType = request.headers.get("content-type") ?? "";
    if (!/^application\\/json(?:\\s*;|$)/i.test(contentType)) {
      return error("unsupported_media_type", "Content-Type must be application/json.", requestId, 415);
    }
    const authorization = request.headers.get("authorization") ?? "";
    const suppliedToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!constantTimeEqual(suppliedToken, config.bearerToken)) {
      return error("unauthorized", "Worker authentication failed.", requestId, 401);
    }

    const raw = await readBoundedBody(request, maxBodyBytes);
    if (raw === null) return error("request_too_large", "Request body exceeds the configured limit.", requestId, 413);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return error("invalid_json", "Request body must be valid JSON.", requestId, 400);
    }
    const input = parseChatRequest(parsed, limits);
    if (!input) return error("invalid_request", "Chat request failed validation.", requestId, 400);
    if (input.model !== config.engine.modelKey) {
      return error("unknown_model", "Requested model is not enabled on this worker.", requestId, 404);
    }
    if (!await config.engine.isReady().catch(() => false)) {
      return error("model_not_ready", "The local model is not ready.", requestId, 503, true);
    }

    if (activeRequests >= maxConcurrent) {
      return error("worker_busy", "Worker capacity is temporarily full.", requestId, 503, true);
    }

    activeRequests++;
    const controller = new AbortController();
    let timeoutHandle: ReturnType<typeof setTimeout>;
    // Keep the capacity slot reserved until the engine actually settles. A timeout
    // only aborts the signal; engines that ignore cancellation must not free capacity.
    const generationPromise = Promise.resolve().then(() => config.engine.generate({
      messages: input.messages,
      temperature: input.temperature ?? 0.7,
      maxTokens: input.max_tokens ?? 512,
      signal: controller.signal,
    })).then(
      (result) => { activeRequests--; return result; },
      (cause) => { activeRequests--; throw cause; },
    );
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        controller.abort();
        reject(new Error("inference_timeout"));
      }, inferenceTimeoutMs);
    });
    try {
      const result = await Promise.race([generationPromise, timeoutPromise]);
      if (typeof result.content !== "string" || result.content.length < 1 || result.content.length > maxOutputChars) {
        return error("invalid_engine_response", "Local engine returned an invalid response.", requestId, 502);
      }
      const hasUsage = result.promptTokens !== undefined || result.completionTokens !== undefined;
      const validUsage = Number.isSafeInteger(result.promptTokens) && (result.promptTokens ?? -1) >= 0
        && Number.isSafeInteger(result.completionTokens) && (result.completionTokens ?? -1) >= 0
        && Number.isSafeInteger((result.promptTokens ?? 0) + (result.completionTokens ?? 0));
      if (hasUsage && !validUsage) {
        return error("invalid_engine_response", "Local engine returned invalid usage metadata.", requestId, 502);
      }
      const usage = validUsage
        ? { prompt_tokens: result.promptTokens!, completion_tokens: result.completionTokens!, total_tokens: result.promptTokens! + result.completionTokens! }
        : undefined;
      const finishReason = result.finishReason === "length" ? "length" : "stop";
      return json({
        id: requestId,
        model: config.engine.modelKey,
        choices: [{ index: 0, message: { role: "assistant", content: result.content }, finish_reason: finishReason }],
        ...(usage ? { usage } : {}),
      });
    } catch {
      return error(controller.signal.aborted ? "inference_timeout" : "inference_failed", controller.signal.aborted ? "Local inference exceeded its time limit." : "Local inference failed.", requestId, 503, true);
    } finally {
      clearTimeout(timeoutHandle!);
    }
  };
}
