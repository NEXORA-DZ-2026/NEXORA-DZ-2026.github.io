export type WorkerEnvironment = {
  NEXORA_WORKER_TOKEN?: string;
  NEXORA_PRIVATE_RUNTIME_TOKEN?: string;
  NEXORA_PRIVATE_RUNTIME_URL?: string;
  NEXORA_MODEL_KEY?: string;
  NEXORA_MODEL_SHA256?: string;
  NEXORA_WORKER_PORT?: string;
  NEXORA_WORKER_HOST?: string;
};

export type WorkerStartupConfig = {
  workerToken: string;
  runtimeToken: string;
  runtimeUrl: string;
  modelKey: string;
  modelSha256: string;
  host: string;
  port: number;
};

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part, index) => !/^\d+$/.test(host.split(".")[index]) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    parts[0] === 127;
}

export function parseWorkerStartupConfig(env: WorkerEnvironment): WorkerStartupConfig {
  const workerToken = env.NEXORA_WORKER_TOKEN ?? "";
  const runtimeToken = env.NEXORA_PRIVATE_RUNTIME_TOKEN ?? "";
  const runtimeUrl = env.NEXORA_PRIVATE_RUNTIME_URL ?? "";
  const modelKey = env.NEXORA_MODEL_KEY ?? "";
  const modelSha256 = (env.NEXORA_MODEL_SHA256 ?? "").toLowerCase();
  const host = env.NEXORA_WORKER_HOST ?? "127.0.0.1";
  const rawPort = env.NEXORA_WORKER_PORT ?? "8081";
  const port = Number(rawPort);
  if (workerToken.length < 24 || runtimeToken.length < 24) throw new Error("Private worker and runtime secrets must each contain at least 24 characters.");
  if (!modelKey || modelKey.length > 120) throw new Error("A fixed NEXORA model key is required.");
  if (!/^[a-f0-9]{64}$/.test(modelSha256)) throw new Error("A pinned model SHA-256 checksum is required.");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Worker port must be an integer between 1024 and 65535.");
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && !isPrivateIpv4(host)) {
    throw new Error("Worker host must be loopback or a private IPv4 address.");
  }
  if (!runtimeUrl) throw new Error("Private runtime URL is required.");
  return { workerToken, runtimeToken, runtimeUrl, modelKey, modelSha256, host, port };
}
