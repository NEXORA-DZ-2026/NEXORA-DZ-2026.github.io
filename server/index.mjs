import { startNexoraServer } from "./core/server.mjs";

const server = startNexoraServer();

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
