# NEXORA Core API Contract v1

**Status:** provider-neutral source contracts and tests only. Not deployed or connected to production.

## Ownership boundary
Application services depend on NEXORA interfaces, not a vendor SDK. Identity, authorization, quotas, job persistence, object storage, capability workers and audit events are separate ports. Implementations may be replaced without rewriting product workflows.

## Security invariants
- A server-side identity adapter must verify credentials and produce the principal; never accept role or user ID claims from request JSON.
- Authorization and quota reservation must complete before creating a job or allocating compute.
- Video generation is owner-only and must be rejected using a server-trusted role.
- Object IDs are opaque; each storage adapter must enforce ownership and private access.
- Errors must not expose secrets, provider credentials, internal hostnames or stack traces.
- Every state-changing request receives a correlation ID and an audit record.
- The API must fail closed when identity, authorization, quota or worker dependencies are unavailable.

## Capability contract
v1 defines chat.generate, image.generate, image.edit, video.generate, voice.synthesize and voice.transcribe. Defining a capability does not mean its worker exists or is enabled. A capability can be advertised as ready only after its adapter passes security, quality, privacy, load and recovery tests.

## Current status
This is a portable TypeScript contract with validation tests. It has no production adapter, no database implementation, no queue, no storage implementation, and no model weights. Existing production services remain unchanged. No data is migrated or sent to a new provider.

## Input validation hardening

The v1 source validator rejects unknown top-level and message fields (preventing accidental mass assignment), trims and rejects blank chat content, applies bounded primitive-only media options, and enforces capability-specific required inputs. Image edits require an owned opaque source-object identifier plus an instruction; transcription requires a source-object identifier. These checks are contract-level validation only: production authorization and object ownership must still be enforced by trusted server adapters.
