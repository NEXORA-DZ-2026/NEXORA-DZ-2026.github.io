import { startNexoraServer } from "./core/server.mjs";
import { createSupabaseAccessTokenVerifier } from "./core/supabase-access-token-verifier.mjs";

const authConfigured = [
  process.env.NEXORA_SUPABASE_URL,
  process.env.NEXORA_SUPABASE_ANON_KEY,
  process.env.NEXORA_TENANT_ID,
  process.env.NEXORA_OWNER_USER_ID,
].every((value) => typeof value === "string" && value.trim());

const verifyAccessToken = authConfigured
  ? createSupabaseAccessTokenVerifier({
      supabaseUrl: process.env.NEXORA_SUPABASE_URL,
      anonKey: process.env.NEXORA_SUPABASE_ANON_KEY,
      tenantId: process.env.NEXORA_TENANT_ID,
      ownerUserId: process.env.NEXORA_OWNER_USER_ID,
    })
  : null;

if (!authConfigured) {
  process.stderr.write(
    "NEXORA Core: Supabase Auth verifier is not configured; authenticated routes fail closed.\n",
  );
}

const server = startNexoraServer({ verifyAccessToken });

server.on("listening", () => {
  const address = server.address();
  process.stdout.write(
    `NEXORA Core listening on ${address.address}:${address.port}\n`,
  );
});

server.on("error", (error) => {
  process.stderr.write(`NEXORA Core startup/runtime error: ${error.message}\n`);
  process.exitCode = 1;
});

function shutdown(signal) {
  process.stdout.write(`Received ${signal}; shutting down NEXORA Core\n`);
  server.close((error) => {
    if (error) {
      process.stderr.write(`Shutdown error: ${error.message}\n`);
      process.exitCode = 1;
    }
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
