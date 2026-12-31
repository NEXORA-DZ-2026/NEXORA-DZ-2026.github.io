import type { ChatMessage, ChatResult, LocalChatEngine } from "./worker.ts";

export type PrivateRuntimeConfig = {
  baseUrl: string;
  bearerToken: string;
  modelKey: string;
  modelSha256: string;
  fetcher?: typeof fetch;
  maxResponseBytes?: number;
};

function validateBaseUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("Private runtime base URL is invalid."); }
  const localHttp = url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]");
  if (url.protocol !== "https:" && !localHttp) {
    throw new Error("Private runtime must use HTTPS, except loopback HTTP.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("Private runtime URL must not contain credentials, query, or fragment.");
  }
  url.pathname = url.pathname.replace(/\/$/, "");
  return url;
}

function safeCount(value: unknown): number | undefined {
  return Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined;
}

function hasJsonContentType(response: Response): boolean {
  return /^application\\/(?:[a-z0-9.+-]*\\+)?json(?:\\s*;|\\s*$)/i.test(
    response.headers.get("content-type") ?? "",
  );
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("Private inference response exceeded its limit.");
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let output = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error("Private inference response exceeded its limit.");
      }
      output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
    return output;
  } finally {
    reader.releaseLock();
  }
}

export function createPrivateRuntimeChatEngine(config: PrivateRuntimeConfig): LocalChatEngine {
  if (!config.bearerToken || config.bearerToken.length < 24) throw new Error("A strong private runtime token is required.");
  if (!config.modelKey || config.modelKey.length > 120) throw new Error("A valid fixed model key is required.");
  if (!/^[a-f0-9]{64}$/i.test(config.modelSha256)) throw new Error("A pinned model SHA-256 checksum is required.");
  const expectedSha256 = config.modelSha256.toLowerCase();
  const base = validateBaseUrl(config.baseUrl);
  const fetcher = config.fetcher ?? fetch;
  const maxResponseBytes = config.maxResponseBytes ?? 1_048_576;
  if (!Number.isInteger(maxResponseBytes) || maxResponseBytes < 1024 || maxResponseBytes > 8 * 1024 * 1024) {
    throw new Error("maxResponseBytes must be between 1024 and 8388608.");
  }

  const headers = { authorization: `Bearer ${config.bearerToken}` };
  return {
    modelKey: config.modelKey,
    isReady: async () => {
      try {
        const response = await fetcher(new URL(`${base.pathname}/health`.replace(/^\/{2,}/, "/"), base), {
          method: "GET", headers, redirect: "error",
        });
        if (!response.ok || !hasJsonContentType(response)) return false;
        const text = await readBoundedText(response, 16_384);
        const payload = JSON.parse(text);
        return payload?.status === "ready" &&
          payload.artifact_loaded === true &&
          payload.artifact_verified === true &&
          typeof payload.artifact_sha256 === "string" &&
          payload.artifact_sha256.toLowerCase() === expectedSha256;
      } catch { return false; }
    },
    generate: async ({ messages, temperature, maxTokens, signal }) => {
      const response = await fetcher(new URL(`${base.pathname}/v1/chat/completions`.replace(/^\/{2,}/, "/"), base), {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        redirect: "error",
        signal,
        body: JSON.stringify({
          model: config.modelKey,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: false,
        }),
      });
      if (!response.ok) throw new Error("Private inference runtime returned a non-success status.");
      if (!hasJsonContentType(response)) throw new Error("Private inference runtime returned a non-JSON content type.");
      const raw = await readBoundedText(response, maxResponseBytes);
      let payload: any;
      try { payload = JSON.parse(raw); } catch { throw new Error("Private inference runtime returned invalid JSON."); }
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) throw new Error("Private inference runtime returned no message.");
      const finish = payload?.choices?.[0]?.finish_reason;
      const promptTokens = safeCount(payload?.usage?.prompt_tokens);
      const completionTokens = safeCount(payload?.usage?.completion_tokens);
      const result: ChatResult = {
        content,
        ...(finish === "length" || finish === "stop" ? { finishReason: finish } : {}),
        ...(promptTokens !== undefined && completionTokens !== undefined ? { promptTokens, completionTokens } : {}),
      };
      if (payload?.usage && (promptTokens === undefined || completionTokens === undefined)) {
        throw new Error("Private inference runtime returned invalid usage metadata.");
      }
      return result;
    },
  };
}
