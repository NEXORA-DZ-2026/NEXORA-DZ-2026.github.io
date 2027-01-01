# NEXORA Free-Plan Database Backup Runbook
Date: 2027-01-01
Project: axobukkkzamsejlemzhn
Status: design/runbook only — no backup file has been exported and no restore has been tested.

## Current verified state

- Supabase project is on the Free plan; Dashboard reports no scheduled backups.
- Point-in-Time Recovery and restore-to-new-project require paid features.
- Read-only query on 2027-01-01 reported PostgreSQL 17.12 and database size 26 MB.
- The same query counted 105 ordinary/partitioned tables in the public/private schemas. This is not the same count as all relations/views in the schema catalog snapshot.
- No production settings, schema, data, auth, storage, functions, or DNS were changed during this inspection.

## Supported logical export path

Supabase recommends that Free-plan projects regularly export data with the Supabase CLI and keep off-site copies:
https://supabase.com/docs/guides/platform/backups

The documented CLI workflow uses a machine with Supabase CLI, Docker, and PostgreSQL client tools, plus a database connection string:

1. Export custom roles:
   `supabase db dump --remote="$SUPABASE_DB_URL" -f roles.sql --role-only`
2. Export application schema:
   `supabase db dump --remote="$SUPABASE_DB_URL" -f schema.sql`
3. Export table data:
   `supabase db dump --remote="$SUPABASE_DB_URL" -f data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"`

Official instructions:
https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

Important exclusions and separate recovery work:
- These logical dumps do not include Vault secrets.
- The standard dump excludes Supabase-managed auth/storage schemas and extension-managed schemas.
- Migration history is not included by the standard schema/data dump; preserve it separately if needed.
- Customizations inside auth/storage (such as custom triggers and RLS policies) need a separate reviewed diff/export.
- Storage object bytes are not database rows. Back up Storage objects separately.
- Edge Functions, Auth configuration/API keys, Realtime configuration, database settings/extensions, integrations, and project settings require separate inventory/recovery.
- Do not place database dumps, user data, credentials, database URLs, access tokens, Vault secrets, or encryption keys in this public GitHub repository.

## Restore safety

- Restore only into a separate, isolated test project/environment, never into production as an experiment.
- Review and sanitize roles, grants, ownership, extensions, managed-schema customizations, and triggers before restore.
- Verify row counts, constraints, indexes, RLS policies, representative application flows, and storage object availability after restore.
- A dump is not a proven backup until a restore test succeeds.
- Never reset the database password solely to perform a backup without an approved credential-handling plan.
- Never commit a plaintext dump or a secret-bearing file to GitHub.

## Current blocker / next implementation decision

The user operates from an Android phone and has no PC. The documented Supabase CLI path requires CLI/Docker tooling; the connected Supabase tools available in this workspace can inspect/query the database but do not provide a native full logical-dump download action.

A secure remote-runner workflow may be designed next, but it must:
1. keep the repository public without publishing readable dumps;
2. use a strong client-side encryption scheme before artifact upload;
3. keep the decryption key outside GitHub and outside the workflow logs;
4. avoid printing the database URL or any credentials;
5. use a manually triggered, read-only export job;
6. have an explicit artifact retention and off-site copy policy;
7. separately handle Storage object bytes and managed-schema customizations.

Do not enable or run such a workflow until its security design and secret setup are reviewed. No credentials are requested or stored in this repository by this runbook.


## Manual encrypted export workflow scaffold

A manually triggered workflow has been added at:
`.github/workflows/nexora-encrypted-db-export.yml`

It is a scaffold on the unmerged architecture branch only. It has not been executed and is not available as a production backup until the branch is reviewed and merged to the default branch.

Required GitHub repository configuration before any run:
- Secret `SUPABASE_DB_URL`: the database connection string, entered only in GitHub Actions secrets; never put it in code, chat, or logs.
- Repository variable `NEXORA_BACKUP_AGE_RECIPIENT`: the public age recipient string (starts with `age1`). The matching private age identity must remain offline and outside GitHub.
- User must independently retain the private age identity and test decryption locally before relying on the export.

Workflow safeguards:
- Manual `workflow_dispatch` only; requires the exact confirmation text `BACKUP`.
- Exports only public/private logical roles, schema, and table data.
- Encrypts the archive with the public age recipient before artifact upload.
- Uploads only ciphertext and its SHA-256 checksum; artifact retention is seven days.
- Deletes plaintext working files from the ephemeral runner after encryption.
- No database writes or migrations are issued by the workflow.

Important: This workflow is not yet approved for use. Before merging/running, review Supabase CLI command compatibility, public repository Actions settings, artifact access, secret scope, age decryption procedure, and the completeness gaps listed above. Do not merge or run without explicit user approval. A seven-day GitHub artifact is temporary transport, not a durable off-site retention strategy; download the encrypted artifact and store a second copy in a separate secure location.


## CLI compatibility review (2027-01-01)

The current Supabase CLI reference documents `--remote=<ref|branch|url>` for `supabase db dump`. It states that `--db-url` is deprecated in CLI v3 and removed in v4. The workflow has therefore been updated to use `--remote="$SUPABASE_DB_URL"` for all three dumps.
Reference: https://supabase.com/docs/reference/cli/supabase-config

The same CLI reference states that `db dump` runs `pg_dump` in a container and excludes Supabase-managed schemas (including auth, storage, and extension-created schemas). The GitHub-hosted Ubuntu runner provides Docker, but the workflow has not yet been executed against this project; actual command compatibility and network access remain unverified.

Security review:
- This repository is public. GitHub Actions artifacts are accessible to repository readers; therefore only ciphertext may ever be uploaded. Treat the encrypted artifact as public-distribution ciphertext and keep the age private identity offline.
- The database URL is a highly privileged secret. Do not add it until branch protections and workflow review are satisfactory.
- The workflow now installs the Supabase CLI v3 maintenance channel using `supabase/setup-cli@v3` with `version: 3.8.0`, avoiding an unreviewed major-version jump to v4. This tracks the latest v3 stable patch rather than a fixed patch number; record the exact resolved version from a successful dry validation before enabling production exports.
- Do not run the workflow until the workflow has been independently reviewed and the age decrypt/restore procedure is ready.


### Official command alignment

The workflow commands now follow Supabase's current Backup and Restore guide: role-only dump, schema dump, and data-only COPY dump excluding `storage.buckets_vectors` and `storage.vector_indexes`. The schema/data dumps no longer hard-limit output to `public,private`, so other user-created schemas are not silently omitted. This still excludes Supabase-managed schemas and extension-created schemas by design.
Reference: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore


### Workflow log confidentiality

The export workflow redirects each Supabase CLI dump's standard output and error output to temporary runner files and emits only a generic failure message. This avoids accidentally printing the resolved remote database target or connection details into GitHub Actions logs. The temporary diagnostic files are not included in the encrypted archive and are removed with the temporary export directory.
The secret-free CLI compatibility job is now part of the established `nexora-core-server-check.yml` workflow, which already exists on the base branch and is triggered by relevant PR file changes. It installs the same Supabase CLI v3.8.0 pinned release and checks that the required `db dump` flags exist. It does not connect to NEXORA or export data. The separate newly added workflow was removed because a workflow introduced only inside a PR is not a dependable way to trigger its own first PR validation. The compatibility job has not yet produced a confirmed run on the latest branch head.


### GitHub Actions trigger correction

The CLI compatibility test was moved into the existing Core Server Checks workflow, and the standalone compatibility workflow was removed. The existing workflow's pull-request path filters now include the encrypted-export workflow and the compatibility-check changes. This avoids relying on a brand-new workflow file in the PR to validate itself. No export secrets are used by this compatibility job.


### Corrected CLI release pin (2027-01-01)

The first real GitHub Actions run proved that `v3.stable` is not a published CLI dist-tag for the current major; it is intended for an older major's maintenance line. The compatibility and export workflows are now pinned to the published Supabase CLI `3.8.0` release. This exact version is confirmed by the npm package listing and Supabase's CLI v3 migration guidance. The compatibility workflow will verify the command flags on the next PR run. This does not yet prove an actual remote dump works.
Sources:
- https://www.npmjs.com/package/supabase
- https://supabase.com/docs/guides/local-development/cli/migrating-to-v3


### Observed CI failures and corrective commits

The first PR run (run 78) provided real evidence:
- `core-server`: passed.
- `postgres-integration`: passed against an ephemeral PostgreSQL 16 service, including persistence/replay/concurrency coverage.
- `backup-cli-compatibility`: failed during setup because `v3.stable` is not a valid current-major tag. This was corrected to exact published CLI version `3.8.0`.

The next PR run (run 79) confirmed CLI setup succeeded and reported CLI version `3.8.0`, but the flag-check script itself failed because GNU grep interpreted a flag beginning with `--` as an option. The check was corrected to use `grep -Fq -- "$flag"`. A subsequent run for the latest correction has not yet been observed.

No DB URL or age recipient was supplied to these checks. They did not connect to the live NEXORA project and did not export any data. The real export workflow remains unrun.


### Successful compatibility validation (run 82)

On the latest PR run, the backup CLI compatibility job completed successfully:
- Supabase CLI setup succeeded with exact version `3.8.0`.
- `supabase db dump --help` ran successfully.
- Required flags `--remote`, `--role-only`, `--schema`, `--data-only`, `--use-copy`, and `--exclude` were detected.
- The flag matcher was corrected to `grep -Fq --` so leading double-dash patterns are handled correctly.

The Core Server job also passed on this run. The isolated PostgreSQL integration job was still running when this note was written. This validates CLI installation and option presence only, not a live remote export, archive integrity, encryption/decryption, or restore.


### Supabase CLI selector correction (2027-01-01, latest review)

A fresh review of the official `supabase/setup-cli` documentation and the actual GitHub Actions log corrected the earlier notes above:

- The log for Core Server Checks run 78 shows the compatibility job failed at setup with: `No published Supabase CLI version matches "v3.stable"`. The run did **not** install a CLI version or test dump flags.
- The official setup action documents `v<N>.stable` as the maintenance channel for an older major (example: `v2.stable`), not as the selector for the current v3 major.
- Both the compatibility job and encrypted export workflow have therefore been changed to `version: ^3`, a semver range supported by setup-cli v3.2.0 and later. This selects a published non-deprecated v3 CLI release and avoids inventing an exact patch version.
- The stale path filter for the removed standalone compatibility workflow was removed.
- The corrected workflow commit is `c9e93337e900e601465ef7c5c6066bb6ad0085f1`; the export-workflow alignment commit is `2251a8ce1c5d38ab2521cd6cafe07542bb42f7f2`.
- No PR workflow run was visible for those latest commits at the time of this update. Therefore the new `^3` selector and flag test are **not yet validated by CI**.

Official reference: https://github.com/supabase/setup-cli/blob/main/README.md

No backup export was run. No Supabase database connection secret or age recipient was configured or used. Do not treat any historical note above that says CLI 3.8.0 passed as current validation of the new `^3` workflow; the only verified successful PostgreSQL/core tests remain those recorded for run 78, while the CLI setup in that run failed.


### Confirmed CLI compatibility and core integration (run 87)

GitHub Actions run 87 for commit `33f568a98a351e5627fda25902401c192b937d15` completed these jobs successfully:
- `backup-cli-compatibility`: installed Supabase CLI through `supabase/setup-cli@v3` with `version: ^3`; ran `supabase db dump --help`; verified `--remote`, `--role-only`, `--schema`, `--data-only`, `--use-copy`, and `--exclude`.
- `core-server`: syntax checks and isolated server tests passed.
- `postgres-integration`: real ephemeral PostgreSQL 16 persistence, restart, concurrent refresh, and replay behavior test passed.

This confirms the CLI setup selector and presence of the required flags, not a successful connection to the live Supabase project. The encrypted export workflow was not run; no live database URL or age key was used. No restore was performed.


### Successful encryption round-trip test (run 89)

GitHub Actions run 89 for commit `5702a11c2239d76780976e9b615d5231f0277485` confirmed:
- `backup-encryption-roundtrip` passed.
- The job generated an ephemeral age test identity, encrypted a synthetic archive, verified its SHA-256 checksum, decrypted it, extracted it, and byte-compared the restored fixture with the original.
- The ephemeral test key and files were deleted by the runner cleanup trap.
- `core-server`, `backup-cli-compatibility`, the frontend validation workflow, and Cloudflare Pages static build check also passed on this commit.
- At the time of recording, the PostgreSQL integration job in run 89 was still running; its result must be checked separately.

This proves the age archive round-trip and checksum procedure on synthetic data only. It does not prove the live Supabase export, real-key custody, artifact retention/download, or full platform restore. No live DB credentials or production data were used.


### Completed PostgreSQL integration and full CI result (run 89)

The final job poll confirmed that run 89 completed successfully:
- `postgres-integration` passed against an ephemeral PostgreSQL 16 service. Its test ran the real PostgreSQL session-store migration, verified persistence across manager recreation (restart simulation), exercised concurrent refresh-token rotation, and checked replay-family revocation.
- `backup-encryption-roundtrip` passed.
- `backup-cli-compatibility` passed.
- `core-server` passed.
- The separate NEXORA frontend validation run 876 passed.
- The Cloudflare Pages static build check run 99 passed.

These are CI validations on synthetic/isolated fixtures. They do not constitute a live Supabase backup, a production deployment, or a full restore drill. The PostgreSQL service was ephemeral and unrelated to the live NEXORA database.


### Storage object backup design investigation

Supabase's current Storage documentation confirms that object bytes are separate from the database metadata and recommends bulk export through the CLI or an S3-compatible client. The documented CLI surface includes `supabase storage ls` and `supabase storage cp <src> <dst>`, with hosted targets selected using `--remote`. References:
- https://supabase.com/docs/guides/storage/management/download-objects
- https://supabase.com/docs/reference/cli/supabase-storage-cp
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

A compatibility-only CI check was added to verify the installed Supabase CLI v3 exposes `storage ls` and `storage cp` and accepts `--remote` for both. It performs no project connection and downloads no objects. This check is pending a GitHub Actions run.

The eventual backup must preserve bucket name, object path, and bytes; include private buckets without generating public or signed URLs in logs; create a manifest with object count/size/checksum; encrypt the archive before artifact upload; and handle interrupted/partial downloads safely. Storage metadata remains part of the database export, while object bytes must be exported separately. No Storage objects have been read, copied, downloaded, or changed in this investigation.


### Storage CLI compatibility verified (run 92)

GitHub Actions run 92 completed successfully for the Storage CLI compatibility checks:
- Supabase CLI resolved to version 3.8.0.
- `supabase storage ls --help` executed successfully.
- `supabase storage cp --help` executed successfully.
- Both command help outputs contained the `--remote` target option.
- Database dump flag compatibility also passed.
- The separate age encryption round-trip and core-server tests passed.
- PostgreSQL 16 integration passed, including persistence/restart simulation, concurrent refresh rotation, and replay-family revocation.
- NEXORA validation run 882 and Cloudflare Pages build run 102 passed.

Scope: this verifies CLI command availability and target selection syntax only. It does not verify recursive bucket traversal, downloading private objects, object integrity, rate limits, or restore. No connection to the live NEXORA Supabase project was made and no Storage objects were read or modified.

Important completeness note: Storage object bytes and their metadata are separate. A complete recovery plan must explicitly preserve bucket configuration and object metadata (bucket, path, MIME type, cache control, size, timestamps/metadata where required) alongside the raw object bytes. The ordinary database dump workflow does not, by itself, prove coverage of Supabase-managed Storage metadata. Until an end-to-end isolated fixture proves enumeration, pagination, download, manifest/checksum generation, encryption, and restore, Storage backup remains unimplemented.


### Storage export engine and isolated REST verification

Added:
- `server/core/storage-export.mjs`: a server-side read-only Supabase Storage REST adapter and export engine.
- `server/test/storage-export.test.mjs`: synthetic fixtures covering public and private buckets, nested folders, offset pagination, object downloads, SHA-256 manifest verification, path traversal rejection, object/total-size bounds, duplicate buckets, HTTPS enforcement, and ensuring credentials/response bodies are not exposed in errors.

Safety properties:
- Uses server-only key headers; never intended for browser code.
- Requires HTTPS for non-loopback remote endpoints.
- Does not log credentials or object URLs; response errors expose only HTTP status.
- Traverses folders with depth and count limits; limits object count, per-object size, and total export bytes.
- Writes files with restrictive permissions and atomic temporary-file rename; writes the manifest only after the export completes.
- Manifest records bucket visibility/configuration, object bucket/path, size, SHA-256, timestamps and object metadata.
- Defaults: page size 100, max 100,000 objects, max 100,000 folders, depth 64, max 250 MiB per object, max 5 GiB total. These are conservative safeguards, not proof the current project fits them.

CI run 101 on commit `cc9e7d7ceeb6a18d4921d01285497002f426450f`:
- `core-server` completed successfully: 71 tests, 70 passed, 0 failed, 1 skipped.
- The Storage REST adapter was exercised against a local synthetic HTTP server, including an authenticated private-object download.
- `backup-cli-compatibility` passed for Supabase CLI 3.8.0.
- PostgreSQL integration and age encryption round-trip were still running when this note was written; check the final run result before claiming the entire workflow passed.

Critical boundary:
- The REST test server is synthetic. No live NEXORA Supabase request, bucket enumeration, object download, or restore was performed.
- The export engine is not yet wired into the manual encrypted export workflow. Do not run it against production until a reviewed workflow includes explicit user confirmation, a server-side secret, disk-space checks, safe failure cleanup, encrypted-only artifact upload, and a tested offline decryption/restore path.
- The DB dump and Storage export are still separate pieces. Complete recovery must also include and validate Storage bucket/object metadata, Auth/provider settings, Edge Functions, project settings, and migration source recovery.


### Final CI outcome for Storage export implementation

Final status check for run 101 on head `cc9e7d7ceeb6a18d4921d01285497002f426450f`:
- `core-server`: success; 71 tests, 70 passed, 0 failed, 1 skipped. All Storage export and local REST fixture tests passed.
- `postgres-integration`: success against isolated PostgreSQL 16.
- `backup-encryption-roundtrip`: success.
- `backup-cli-compatibility`: success.
- NEXORA validation run 901: success.
- Cloudflare Pages build run 111 was still pending with no jobs reported at this final poll; do not count it as passed.

This confirms the export engine's synthetic test coverage and the independent CI checks. It still does not confirm a live-project export or restore, and no production secrets were configured or used.


### Additional Storage export hardening

The exporter now refuses to write into a non-directory, symlink, or non-empty destination. This prevents accidental overwrite of existing files and makes each run use a clean staging directory. A dedicated test verifies that an existing marker file remains unchanged when a non-empty destination is rejected.

Consistency limitation: Storage listing and object downloads are not a point-in-time snapshot. If users upload, replace, or delete objects during an export, the manifest may represent a mixed point in time. A production backup run must either coordinate a write freeze/maintenance window or perform a verification pass (re-enumerate and compare object paths/metadata/checksums) and retry any changed objects. The current exporter does not yet implement that second-pass consistency protocol.


### Final validation after destination hardening

Latest source head `8b7f20383d1f3f73a45f3ef6e81379f3db46c17a`:
- Core Server Checks run 105: all four jobs passed (core-server, PostgreSQL integration, Supabase CLI compatibility, age encryption round-trip).
- Core-server test output: 72 tests, 71 passed, 0 failed, 1 skipped.
- The new non-empty destination preservation test passed.
- NEXORA validation run 909: passed.
- Cloudflare Pages build run 115 remained pending with no jobs at final poll.

No live Supabase credentials, database export, Storage download, production mutation, or restore were involved.


### Manually gated encrypted Storage workflow scaffold

Added:
- `.github/workflows/nexora-encrypted-storage-export.yml`
- `server/scripts/export-storage.mjs`

The workflow is manual-only and requires the exact confirmation input `EXPORT_STORAGE`. It expects repository secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, plus the existing public age recipient variable `NEXORA_BACKUP_AGE_RECIPIENT`. It exports Storage into an ephemeral staging directory, archives and encrypts the directory with age, calculates SHA-256 for the ciphertext, removes plaintext staging files, and uploads only the encrypted archive and checksum with seven-day artifact retention.

No secrets were configured and this workflow has not been triggered. The Storage exporter has not been run against the live project. Before any real run, the user must configure secrets independently in GitHub, preserve the private age identity offline, and approve the run. The service-role key must never be pasted into chat, committed to source, or exposed to the browser.

The current workflow is a scaffold pending CI syntax validation and an isolated end-to-end run using a disposable Supabase test project. A live export remains blocked until that isolated workflow test and a decryption/restore drill are complete.


### Final CI validation for the gated Storage workflow scaffold

Core Server Checks run 111 on commit `5c82904e632acdaf88289614d5e719e14894bcc4` completed successfully:
- Actionlint v1.7.7 validated `.github/workflows/nexora-encrypted-storage-export.yml` syntax and expressions.
- Node syntax checks passed for the Storage export engine and runner.
- Core test suite: 72 tests, 71 passed, 0 failed, 1 skipped.
- PostgreSQL 16 integration passed.
- Supabase CLI v3 compatibility passed.
- age encryption/checksum/decryption round-trip passed.
- NEXORA validation run 922 passed.
- Cloudflare Pages build check run 121 remained pending at the time of final poll.

The workflow is syntax-validated but has not been manually dispatched. No repository secrets were configured, no real project credentials were used, and no live Storage export or restore was performed.


### Two-pass Storage consistency verification

The Storage exporter now performs a second read-only verification pass before writing its manifest:
- Re-lists bucket configuration and compares bucket names, public/private visibility, file-size limits, and allowed MIME types.
- Re-enumerates the complete object path set and compares object count, IDs, update timestamps, and metadata.
- Re-downloads each object and compares its SHA-256 with the first-pass export.
- Refuses to write the final manifest if a bucket, object inventory, object metadata, or object bytes changed during the export.

This doubles object-download traffic in the verification pass and is bounded by the configured total export limit for the first pass; the second pass is bounded by object count and object size through the same object inventory but may add up to another export's worth of traffic. A failed verification leaves no completion manifest, and the workflow's temporary staging directory is removed on exit.

This is a consistency check, not a transactional point-in-time snapshot: a change could still occur immediately after its verification read. A strict point-in-time guarantee requires a storage write freeze or provider-supported snapshot semantics. The workflow remains manual-only and is not approved for live execution.


### Final Storage transport hardening

The REST adapter now:
- Rejects redirects so the server-only authorization headers are never intentionally forwarded to a redirect target.
- Rejects endpoint URLs containing embedded credentials, query strings, or fragments.
- Streams downloaded object bodies and stops once the configured per-object byte limit is exceeded, rather than buffering an unbounded response.
- Applies a bounded request timeout and generic error messages that do not include response bodies or credentials.

The export runner passes the same 250 MiB per-object ceiling used by the export engine. The manual workflow scopes Supabase and age values to only the steps that need them (not the entire job) and checks for at least 12 GiB of free temporary disk before staging the raw export and encrypted archive. It still uploads only ciphertext and its checksum.

These changes reduce credential exposure and memory/disk exhaustion risk, but do not replace the missing disposable-project end-to-end restore drill or the separate backup of complete Supabase Storage database metadata.


### Final validation after two-pass verification and transport hardening

Core Server Checks run 126 on commit `4a25f39754089ef91bb7a7a907193ad5d9086668` completed successfully:
- `core-server`: success; 78 tests, 77 passed, 0 failed, 1 skipped.
- Actionlint validation of the manually gated Storage workflow: success.
- PostgreSQL 16 integration: success.
- Supabase CLI v3 compatibility checks: success.
- age encryption/checksum/decryption round-trip: success.
- NEXORA validation run 953: success.
- Cloudflare Pages build check run 136: success.

The tests include private-bucket download through a synthetic local REST server, paginated nested paths, mutation detection between export and verification, changed bucket privacy configuration, bounded streaming download, redirect rejection, destination safety, and checksum validation.

These are code and isolated-fixture checks only. No live NEXORA Supabase credentials were configured or used, no real object was downloaded, no backup artifact was created, and no restore was attempted. Full Storage metadata fidelity and a disposable-project restore drill remain open blockers. PR #60 remains draft and unmerged.


## Storage metadata exporter added (2027-01-01)

A read-only metadata exporter has been added on the architecture branch:
- `server/core/storage-metadata-export.mjs`
- `server/scripts/export-storage-metadata.mjs`
- `server/test/storage-metadata-export.test.mjs`

It reads `storage.buckets`, `storage.objects`, and `storage.migrations` through a PostgreSQL connection in one `REPEATABLE READ READ ONLY` transaction. Rows are serialized as JSON without changing the managed schema or records. The export is paginated, bounded by a maximum row count, written atomically, and rolled back on query failure. The workflow now requires a separate `SUPABASE_DB_URL` GitHub secret and includes this metadata file in the encrypted archive. The PostgreSQL client is pinned to `pg@8.23.1`.

Live read-only inventory on 2027-01-01:
- `storage.buckets`: 8 rows.
- `storage.objects`: 31 rows.
- `storage.migrations`: 84 rows.
- All 8 buckets report versioning status `DISABLED`.
- No archived object rows or delete-marker rows were found.
- Current objects by bucket: music-library 1, nexora-stories 10, public-media 20; the other five buckets have zero objects.

Important restore boundary:
- The metadata JSON is an evidence/recovery manifest, not SQL to replay into Supabase-managed `storage` tables.
- Supabase documents the Storage schema as read-only and warns that SQL modifications can orphan provider objects or conflict with Storage service updates.
- The Storage REST listing/download interface does not expose every database column. The PostgreSQL snapshot captures those fields, including ownership, path tokens, user metadata, version flags, bucket lifecycle/configuration fields, and Storage migration history.
- Restoring file bytes and bucket settings through supported APIs may be possible, but exact restoration of service-managed metadata (original ownership/timestamps/path tokens and historical version records) is not yet proven and must not be claimed.
- The exporter and workflow are still unvalidated against a disposable Supabase environment. The live NEXORA export has not been run. The added workflow is manual-only and requires explicit `EXPORT_STORAGE` confirmation; no secrets have been configured by this work.

References:
- https://supabase.com/docs/guides/storage/schema/design
- https://supabase.com/docs/guides/storage/security/ownership


### Storage export consistency gate

A second verification module and CLI step have been added:
- `server/core/storage-export-verify.mjs`
- `server/scripts/verify-storage-export.mjs`

Before encryption, the workflow now compares the PostgreSQL metadata snapshot with the REST export:
- bucket IDs, names, public visibility, size limits, and allowed MIME types;
- exact current object path set and row count;
- object IDs, timestamps, and Storage metadata.
- refuses archived objects, delete markers, or any bucket with versioning enabled until version-aware file export is implemented.

The PostgreSQL driver installation is now a separate workflow step with no database URL or service-role secret in its environment, and npm lifecycle scripts are disabled during installation. Secrets are scoped only to the actual export step.

Synthetic tests cover metadata pagination, read-only transaction behavior, rollback on read failure, metadata/REST consistency, and refusal of versioned or archived data. These tests do not replace a disposable Supabase end-to-end export/restore drill.


### Pre-encryption local archive integrity verification (2027-01-01)

The Storage cross-export verifier now also checks every locally exported object file before the archive is encrypted:
- validates the manifest SHA-256 format and expected byte length;
- rejects symlinks and non-regular file/directory path components;
- hashes the actual file on disk and compares it with the manifest;
- fails closed if a file is modified or truncated after download.

A synthetic tamper test modifies an exported object after manifest creation and confirms that verification refuses the archive.

CI for commit `78cf21c60a71baf6d2f46819ce4c96259ee49bac`:
- Core server job: success; 85 tests total, 84 passed, 0 failed, 1 skipped.
- PostgreSQL integration job: success against an ephemeral CI PostgreSQL service.
- Backup encryption round-trip: success with an ephemeral test key.
- Supabase CLI compatibility: success without connecting to NEXORA.
- Frontend/NEXORA validation: success.
- Cloudflare Pages build check: success.

These checks validate code, fixtures, encryption mechanics, and an isolated PostgreSQL integration test only. They do not constitute a live NEXORA Storage export or a restore into another Supabase project.


### Isolated Storage archive restore rehearsal

A CI-only restore rehearsal now creates a synthetic Storage export containing one fixture bucket, metadata snapshot, manifest and object file. It packages the fixture as a tar.gz archive, extracts it into a separate empty temporary directory using non-owner/non-permission-preserving extraction, then reruns the full metadata, manifest, path and SHA-256 verifier against the restored directory. It also checks the restored object bytes.

This is an isolated archive/file restore test only. It does not recreate Supabase buckets, policies, ownership, timestamps, Auth records, Edge Functions, or managed Storage metadata in a live Supabase project. No NEXORA production data is involved.


### Database export workflow secret-scope hardening (2027-01-01)

The logical database export workflow now exposes `SUPABASE_DB_URL` and the age recipient only to the configuration-validation and export steps. CLI and encryption-tool installation steps run without backup secrets. Plaintext SQL dumps and the temporary tar archive are created only under a per-run temporary directory with an exit cleanup trap; only the encrypted archive and its checksum are written to the workspace for artifact upload. No live export was started as part of this change.


### Database archive pre-encryption validation (2027-01-01)

Before encryption, the manual database-export workflow now checks the generated gzip stream and validates that the archive contains exactly the three expected top-level SQL files (`roles.sql`, `schema.sql`, and `data.sql`). An unexpected, missing, or malformed archive entry aborts the workflow before encryption or artifact upload. This is an archive-structure check, not a restore test and not proof that a live database dump is complete or restorable.


### Auth user recovery boundary and safe export design (2027-01-01)

The standard Supabase CLI logical dump excludes the managed `auth` schema. Supabase's User Management guide documents a separate read/export route through the SQL Editor for `auth.users`; it does not make the standard CLI archive a complete Auth backup:
- https://supabase.com/docs/guides/auth/managing-user-data
- https://supabase.com/docs/guides/platform/backups

Do not use an unrestricted `SELECT *` export as an operational backup. Auth rows can contain password hashes, confirmation/recovery tokens, provider identity data, and personally identifying information. Any Auth recovery export must be deliberately allowlisted, encrypted before it leaves the trusted runner, excluded from logs and public artifacts in plaintext, and governed as highly sensitive credential material.

Proposed read-only recovery package (not yet implemented or run):
1. Inventory the actual PostgreSQL 17 Auth table/column definitions and constraints from this project before selecting fields; never assume a fixed Supabase Auth schema version.
2. Export only the minimum user and identity fields required for account continuity, preserving stable user UUIDs and provider identity relationships where supported. Treat password hashes as credentials: include them only if the chosen recovery design explicitly requires password continuity and the hash algorithm is verified as supported by the target Auth version. Never export plaintext passwords, live access/refresh tokens, confirmation tokens, recovery tokens, or MFA secrets as ordinary backup fields.
3. Record provider/Auth configuration separately through a reviewed settings inventory; do not assume SQL rows reproduce Dashboard settings, API keys, OAuth secrets, SMTP/SMS settings, or signing keys.
4. Encrypt the Auth export with the same offline-held age recipient before artifact upload. Keep it separate from the ordinary database dump in access controls and retention policy.
5. Restore only through a supported Auth migration/import path or controlled Auth Admin API process in a disposable target project. Do not replay SQL into Supabase-managed `auth.*` tables or claim exact session/MFA continuity without a successful isolated restore test.
6. Validate user UUIDs, email/phone confirmation state, identity-provider links, password sign-in where hash migration is supported, and representative login/recovery flows. Revoke or expire old sessions as part of a planned cutover; never copy live bearer or refresh tokens as a substitute.

Current status: Auth user export/import, Auth provider configuration recovery, signing-key recovery, MFA continuity, and an isolated Auth restore drill are all OPEN. No Auth data was exported or changed by this documentation update.

### Core-server JWT claim compatibility gate

The NEXORA core-server session exchange currently requires verified `tenant_id` and `roles` claims. These are application-specific claims and must not be assumed to exist in every Supabase-issued access token. Supabase documents that authorization-grade metadata belongs in trusted `app_metadata`, not user-editable `user_metadata`; it also documents custom access-token hooks as the mechanism for adding trusted claims:
- https://supabase.com/docs/guides/auth/managing-user-data
- https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook

Before connecting the core server to real NEXORA sessions, define and test the claim contract against the actual token issuer. A trusted server-side mapping or reviewed access-token hook must supply the tenant and role claims, and tests must prove that users cannot self-assign them through user metadata. Do not enable a production hook or alter Auth settings as part of this PR. This integration gate remains OPEN.


### Read-only Auth schema inventory (2027-01-01)

A metadata-only inspection of the live project's `auth` schema was performed after the recovery design review. No Auth row values were selected or exported, and no writes were issued.

Observed base tables (27):
`audit_log_entries`, `custom_oauth_providers`, `flow_state`, `identities`, `instances`, `mfa_amr_claims`, `mfa_challenges`, `mfa_factors`, `mfa_recovery_code_sets`, `mfa_recovery_codes`, `oauth_authorizations`, `oauth_client_states`, `oauth_clients`, `oauth_consents`, `one_time_tokens`, `refresh_tokens`, `saml_providers`, `saml_relay_states`, `schema_migrations`, `scim_tokens`, `scim_users`, `sessions`, `sso_domains`, `sso_providers`, `users`, `webauthn_challenges`, `webauthn_credentials`.

Metadata estimates from `pg_stat_user_tables.n_live_tup` at inspection time:
- `auth.users`: 5 estimated rows; 35 columns.
- `auth.identities`: 5 estimated rows; 9 columns.
- `auth.sessions`: 10 estimated rows; 15 columns.
- `auth.refresh_tokens`: 14 estimated rows; 9 columns.
- `auth.mfa_amr_claims`: 10 estimated rows; 5 columns.
- Other listed tables reported zero estimated live rows; `auth.schema_migrations` reported 85.

These are PostgreSQL statistics estimates, not exact counts or a promise that every table is safe to omit. The schema contains substantially more than user profiles: active session/token state, MFA, WebAuthn, OAuth, SAML, SCIM and provider configuration. A recovery design must explicitly classify each table as (a) durable account/identity data, (b) short-lived session/challenge state that should be invalidated and re-created rather than copied, or (c) provider/configuration data requiring a separate supported export. Do not copy live sessions, refresh tokens, one-time tokens, challenges, or MFA recovery secrets into a routine account export. Do not assume zero estimated rows means the feature is unused without checking exact counts and settings through approved read-only methods.

This inspection does not prove that Auth can be reconstructed from SQL. It strengthens the existing OPEN gate: Auth recovery requires a table-by-table allowlist, credential-handling review, supported import path, and disposable-project restore drill.

### Auth migration path — verified against current Supabase guidance (2027-01-01)

This section refines the earlier recovery boundary above. Supabase's current Auth migration knowledge-base article explicitly states that the complete `auth` schema, including users and hashed passwords, can be migrated between Supabase projects using either a full Dashboard `.backup` file or SQL export/import via the Supabase CLI (for example, `pg_dump` and `psql`). Therefore, a full Auth-schema migration is a supported route; this is different from hand-written row-by-row inserts or exporting only `auth.users`.

Official references:
- https://supabase.com/kb/troubleshooting/migrating-auth-users-between-supabase-projects
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/guides/platform/backups

Important boundaries for NEXORA:
1. The existing encrypted logical DB workflow is not an Auth backup. Supabase documents that the ordinary CLI dump excludes the managed `auth` schema; keep Auth export as a separate, explicitly scoped recovery artifact until a supported full-backup path is implemented and tested.
2. Do not build a custom allowlist that silently omits Auth tables needed for identity relationships or password continuity. If using the documented schema-migration path, capture the complete Auth schema as prescribed for the source/target versions, and restore only into a disposable target project first. Preserve stable user UUIDs and identity relationships.
3. Treat the Auth dump as highly sensitive: encrypt before upload, never log SQL or credentials, restrict artifact access, set short retention, and keep database connection material scoped only to the export/restore steps. Never export plaintext passwords.
4. A target project's signing keys are not automatically equivalent to the source project's keys. Supabase states that different signing keys invalidate existing access/refresh tokens and users must sign in again; this should be NEXORA's default migration assumption. Reusing signing material is a separate security-sensitive operation, not a default recovery shortcut.
5. For the newer asymmetric signing-key system, Supabase states the current private key cannot be exported or reused in another project. A shared-secret key may be imported as a standby key and rotated if one was already securely retained; the legacy JWT secret has a separate migration path and changing it regenerates anon and service_role API keys. Do not attempt key migration or rotate production keys in this PR.
6. The current live Auth inventory includes sessions, refresh tokens, one-time tokens, MFA, WebAuthn, OAuth, SAML and SCIM tables. Even though a full Auth-schema migration is documented, do not promise uninterrupted sessions or MFA continuity until a disposable-project drill verifies the exact source and target versions and configuration. The safe cutover plan should expect users to authenticate again and should invalidate old sessions deliberately.
7. A full database restore also requires separate handling of project configuration, Auth settings/API keys, Storage objects/settings, Edge Functions, Realtime and extensions. A database dump alone is not a complete project migration.

Next implementation gate (OPEN): build a separate manual, encrypted Auth-schema export/restore rehearsal using only documented CLI operations and disposable source/target projects. First validate exact installed CLI/pg_dump help and source PostgreSQL/Auth versions; verify the resulting archive contains the intended Auth schema and no plaintext artifact reaches the workspace. Then restore into a disposable target and test account UUIDs, email/phone identities, password sign-in where supported, provider links and expected forced reauthentication. Do not run this against production or alter signing keys as part of the rehearsal.

Status remains OPEN: no Auth schema export, restore, key operation, or production change was performed by this documentation update.


### Supabase JWT claim normalization in NEXORA Core (2027-01-01)

The Core identity validator now accepts either (a) explicit top-level tenant_id and roles supplied by a trusted token issuer/hook, or (b) the same fields nested under the signed app_metadata claim used by Supabase. It never reads user_metadata for authorization because that metadata is user-editable. If top-level fields are present, they take precedence and must themselves validate; malformed top-level values do not silently fall back to metadata.

Automated tests cover nested Supabase app_metadata, rejection of user_metadata-only authorization, malformed metadata, and tenant-route isolation when attacker-controlled user_metadata conflicts with trusted app_metadata. This validates claim normalization with synthetic verified claims; it does not yet verify a real access token from the live project or prove the project custom hook is configured. Production integration remains blocked until the actual issuer contract is verified.

### Dedicated encrypted Auth-schema export workflow (2027-01-01)

A separate manual workflow now exists at `.github/workflows/nexora-encrypted-auth-export.yml`. It uses the official Supabase-documented `pg_dump` path directly (rather than `supabase db dump`, which deliberately excludes managed `auth`), selecting the complete `auth` schema with a PostgreSQL 17 client. It requires the exact manual confirmation `AUTH_EXPORT`, the existing `SUPABASE_DB_URL` secret and `NEXORA_BACKUP_AGE_RECIPIENT` public variable.

Safeguards:
- Read-only `pg_dump` only; no SQL is applied to any database.
- Database URL is passed to the short-lived container through its environment, not printed in logs.
- SQL is written only to ephemeral runner storage, checked for the Auth schema and core user/identity table definitions, archived, gzip-tested and encrypted with age before artifact upload.
- Only ciphertext and its SHA-256 checksum are uploaded; artifact retention is seven days.
- The workflow is manual-only and has not been run against NEXORA. It is an export scaffold, not proof that the dump is complete, restorable, or safe to import into a live project.
- The Auth archive contains highly sensitive authentication material, including password hashes and potentially provider/session-related records. Keep the private age identity offline and restrict artifact access; do not share the archive publicly despite encryption.

### Supabase project cloning option — additional recovery route

Supabase now documents a beta “Restore to a new project” flow that can copy database schema/data, roles, Auth users and hashed passwords, plus the encryption root key. It is a potential full-project recovery/staging path that should be evaluated separately from the manual logical dumps. It does not carry Storage object bytes/settings, Edge Functions, Auth settings/API keys, Realtime settings, integrations or other project settings; these require manual reconfiguration. The operation is a binary restore and enabled extensions that perform external actions (including cron/network wrappers) may execute after restore. Therefore, do not use it as an unreviewed first restore target. Prefer a disposable isolated target and inspect the source extension/job inventory and destination network isolation first.

Official references:
- https://supabase.com/docs/guides/platform/clone-project
- https://supabase.com/kb/troubleshooting/migrating-auth-users-between-supabase-projects

Current status: workflow committed to the unmerged PR branch only; no Auth export, project clone, restore, credential configuration or production change has occurred.

Auth export workflow implementation review (2027-01-01):
- Installs `age` explicitly before invoking encryption; the runner's preinstalled toolset is not assumed.
- Runs the PostgreSQL 17 dump process under the runner UID/GID so the bind-mounted ephemeral output directory is writable without broadening its permissions.
- Retains SQL ACL statements by not using `--no-privileges`; `--no-owner` avoids source-owner role assumptions. A restore still requires target roles and compatible managed extensions, so this is not a turnkey project restore.
- The core CI actionlint step now validates this Auth workflow and the workflow is included in pull-request path triggers.
- No real database connection has been made by this workflow; only syntax/isolated CI validation is permitted until explicitly configured and run.


### Synthetic Auth-schema dump/restore rehearsal (2027-01-01)

A CI-only rehearsal has been added:
- Script: `server/scripts/test-auth-schema-dump-restore.sh`
- Job: `auth-schema-restore-rehearsal` in `.github/workflows/nexora-core-server-check.yml`
- Uses a disposable PostgreSQL 17 service and the PostgreSQL 17 client container.
- Creates synthetic `auth.users` and `auth.identities` tables, a foreign-key relationship, and a minimal Auth-admin ACL.
- Dumps only the synthetic `auth` schema with `pg_dump --schema=auth --no-owner`, restores it into a separate empty test database, then verifies the user row, identity relationship, and ACL.

This rehearsal tests the PostgreSQL dump/restore mechanics, object dependencies within the synthetic schema, and preservation of grants when target roles already exist. It does **not** use NEXORA data, connect to Supabase, validate Supabase-managed Auth internals, recreate platform-owned roles, prove extension compatibility, or test password sign-in/provider/MFA/session continuity. A passing CI result must not be represented as a successful Supabase Auth restore.

The live Auth export workflow remains manual-only and unrun. A real recovery drill still requires explicitly approved disposable source/target Supabase projects and a supported full-schema migration procedure. No production secrets, database rows, signing keys, or Auth settings were accessed or changed by this CI addition.


### Stronger synthetic Auth restore assertions (2027-01-01)

The isolated PostgreSQL 17 rehearsal now verifies more than row presence:
- the user and identity fixture rows restore exactly once;
- the identity-to-user foreign key is present after restore;
- the unique email constraint remains present;
- the Auth-admin role retains schema USAGE and table SELECT grants.

This improves confidence in generic PostgreSQL schema dump mechanics and ACL preservation when the target roles already exist. It remains a deliberately small synthetic schema; it does not reproduce Supabase Auth's full set of tables, triggers, functions, extensions, grants, ownership, or platform configuration. The live Supabase Auth recovery gap remains open.
