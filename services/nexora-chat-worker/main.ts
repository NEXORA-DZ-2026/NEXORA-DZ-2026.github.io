import { createNexoraChatWorker } from "./worker.ts";
import { createPrivateRuntimeChatEngine } from "./private_runtime_adapter.ts";
import { parseWorkerStartupConfig } from "./startup_config.ts";

const config = parseWorkerStartupConfig({
  NEXORA_WORKER_TOKEN: Deno.env.get("NEXORA_WORKER_TOKEN"),
  NEXORA_PRIVATE_RUNTIME_TOKEN: Deno.env.get("NEXORA_PRIVATE_RUNTIME_TOKEN"),
  NEXORA_PRIVATE_RUNTIME_URL: Deno.env.get("NEXORA_PRIVATE_RUNTIME_URL"),
  NEXORA_MODEL_KEY: Deno.env.get("NEXORA_MODEL_KEY"),
  NEXORA_MODEL_SHA256: Deno.env.get("NEXORA_MODEL_SHA256"),
  NEXORA_WORKER_HOST: Deno.env.get("NEXORA_WORKER_HOST"),
  NEXORA_WORKER_PORT: Deno.env.get("NEXORA_WORKER_PORT"),
});

const engine = createPrivateRuntimeChatEngine({
  baseUrl: config.runtimeUrl,
  bearerToken: config.runtimeToken,
  modelKey: config.modelKey,
  modelSha256: config.modelSha256,
});
const handler = createNexoraChatWorker({
  bearerToken: config.workerToken,
  engine,
});

console.info("NEXORA private chat worker starting on a restricted interface.");
Deno.serve({ hostname: config.host, port: config.port, onListen: ({ port }) => {
  console.info(`NEXORA private chat worker listening on port ${port}.`);
} }, handler);
