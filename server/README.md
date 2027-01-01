# NEXORA Core — isolated foundation

This is the first development-only server slice. It is intentionally small and has
no connection to production services, credentials, user data, or the public app.

## Requirements

- Node.js 22 or newer
- No third-party runtime packages

## Run locally

From the repository root:

```sh
node server/index.mjs
```

The server binds to `127.0.0.1:8080` by default. Optional overrides:

- `NEXORA_HOST`: bind address (default `127.0.0.1`)
- `NEXORA_PORT`: port from 0 to 65535 (default `8080`; 0 asks the OS for a free port)

Do not expose this scaffold to the public internet. Setting a public bind address
does not make it production-ready.

## Initial endpoints

- `GET /healthz`: process liveness only.
- `GET /readyz`: intentionally returns HTTP 503 until required dependencies and
  their real readiness checks exist.
- `POST /v1/session/exchange`: exchanges an upstream token accepted by the injected trusted verifier for a NEXORA session.
- `POST /v1/session/refresh`: rotates the refresh token and access token; replay of a consumed refresh token revokes that token family.
- `POST /v1/session/revoke`: revokes the active NEXORA session associated with the bearer access token.
- `GET /v1/me`: requires a valid NEXORA session token or a bearer token accepted by the trusted verifier and returns normalized principal fields.
- `GET /v1/tenants/:tenantId`: requires a verified principal whose tenant ID exactly matches the requested tenant; cross-tenant access is denied.
- Other paths return a structured 404.

Every response includes a random request ID and conservative baseline response
headers. The service has no business API, authentication, database, storage,
queue, CORS allowlist, or production deployment configuration yet.

## Tests

```sh
node --test server/test/*.test.mjs
```

Tests use only Node's built-in test runner and an ephemeral loopback port.

## Session storage limitation

The current session manager stores only token digests but keeps session state in process memory. It is a test/development adapter: sessions disappear on restart, are not shared across multiple server instances, and are not safe for production deployment. Production requires a durable shared store with atomic refresh rotation, transaction-safe reuse detection, expiry cleanup, revocation propagation, and operational backup/monitoring. Never log or persist raw access/refresh tokens.

## Security boundary

This is not a complete gateway and must not be treated as an internet-facing API.
Before adding business routes, implement and test authentication, authorization,
tenant isolation, request/body limits, rate limiting, audit-safe logging, secret
handling, dependency controls, and a threat model. Readiness must remain closed
until every mandatory dependency is actually checked.

No production cutover, DNS change, provider shutdown, or data migration is part
of this scaffold.
