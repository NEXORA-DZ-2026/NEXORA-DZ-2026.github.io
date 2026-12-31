import { parseWorkerStartupConfig, type WorkerEnvironment } from "./startup_config.ts";

const base: WorkerEnvironment = {
  NEXORA_WORKER_TOKEN: "nexora-worker-token-0123456789",
  NEXORA_PRIVATE_RUNTIME_TOKEN: "nexora-runtime-token-0123456789",
  NEXORA_PRIVATE_RUNTIME_URL: "http://127.0.0.1:8080",
  NEXORA_MODEL_KEY: "nexora-chat-baseline",
  NEXORA_MODEL_SHA256: "a".repeat(64),
};

Deno.test("startup config defaults to loopback and fixed private port", () => {
  const parsed = parseWorkerStartupConfig(base);
  if (parsed.host !== "127.0.0.1" || parsed.port !== 8081 || parsed.modelSha256 !== "a".repeat(64)) throw new Error("Unsafe startup defaults");
});

Deno.test("startup config permits RFC1918 bind addresses but rejects public exposure", () => {
  const parsed = parseWorkerStartupConfig({ ...base, NEXORA_WORKER_HOST: "192.168.1.20" });
  if (parsed.host !== "192.168.1.20") throw new Error("Private interface was rejected");
  for (const host of ["0.0.0.0", "8.8.8.8", "example.com"]) {
    let rejected = false;
    try { parseWorkerStartupConfig({ ...base, NEXORA_WORKER_HOST: host }); } catch { rejected = true; }
    if (!rejected) throw new Error("Public or wildcard bind address was accepted");
  }
});

Deno.test("startup config rejects weak secrets, missing model, invalid checksum and unsafe ports", () => {
  for (const patch of [
    { NEXORA_WORKER_TOKEN: "short" },
    { NEXORA_PRIVATE_RUNTIME_TOKEN: "short" },
    { NEXORA_MODEL_KEY: "" },
    { NEXORA_MODEL_SHA256: "" },
    { NEXORA_MODEL_SHA256: "sha256-not-pinned" },
    { NEXORA_WORKER_PORT: "80" },
    { NEXORA_WORKER_PORT: "not-a-port" },
    { NEXORA_PRIVATE_RUNTIME_URL: "" },
  ]) {
    let rejected = false;
    try { parseWorkerStartupConfig({ ...base, ...patch }); } catch { rejected = true; }
    if (!rejected) throw new Error("Invalid startup configuration was accepted");
  }
});
