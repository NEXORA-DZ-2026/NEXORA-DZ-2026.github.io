# NEXORA Section Closure Register v1

Branch: `ai/nexora-ai-foundation`
Purpose: complete functional sections in a fixed order and avoid reopening closed sections except for a verified regression.

## Closure rule
A section is CLOSED only after:
1. Its complete user flows and owner/staff flows (where applicable) are reviewed against requirements.
2. Data fields, queries, writes, RLS/RPC authorization, and privacy boundaries are checked.
3. Automated regression tests pass on the latest branch commit.
4. End-to-end behavior is tested with appropriate separate accounts and real backend paths.
5. Known limitations and evidence are recorded.
6. Final Android/device/network checks are completed at the final release gate where relevant.

A passing source test or CI run alone is not sufficient for closure. No section is considered closed merely because code was changed.

## Fixed section order and current status

| # | Section | Status |
|---:|---|---|
| 1 | Profile and account identity | IN PROGRESS |
| 2 | Friends and friend requests | NOT STARTED |
| 3 | Messages and groups | NOT STARTED |
| 4 | Notifications and unread badges | NOT STARTED |
| 5 | Music library | NOT STARTED |
| 6 | Videos and Reels | NOT STARTED |
| 7 | Stories and live sessions | NOT STARTED |
| 8 | Pages | NOT STARTED |
| 9 | Promotion and advertising | NOT STARTED |
| 10 | Jobs and recruitment | NOT STARTED |
| 11 | Stores and marketplace | NOT STARTED |
| 12 | Delivery and Aqdili | NOT STARTED |
| 13 | NEXORA AI assistant and generation | NOT STARTED |
| 14 | Settings, privacy, security and account lifecycle | NOT STARTED |
| 15 | Platform-wide launch, recovery, performance and Android release | NOT STARTED |

## Progress
- Fully closed sections: 0 / 15.
- Remaining sections: 15 / 15.
- Current section: 1 — Profile and account identity.
- Previously passing CI checks remain evidence for the exact tests they cover; they do not close whole sections.
- Work stays on the development branch. No merge to main or production deployment is authorized by this register.
- Real Android/network end-to-end tests are deferred to the final platform-wide release section, as agreed. Any section that needs backend behavioral proof before closure remains open until that proof is obtained.


## Current section evidence — 1. Profile and account identity
- Fully closed sections: 0 / 15; remaining sections: 15 / 15.
- Profile query now fetches only the reviewed 17 fields needed by the profile screen.
- Profile regression workflow passed on commit `f5429566a70a5252a48cb3153c41594776d4f154` (test syntax and profile regression assertions).
- Main frontend validation passed on the latest verified code commit (Run 370); the dedicated profile regression workflow also passed (Run 4).
- Supabase rollback-only RLS behavior test passed for five cases: private hidden from non-friend; private visible to owner; friends-only hidden from non-friend; friends-only visible to owner; public visible to non-friend. Test mutations were rolled back.
- Privacy save now requires a returned updated profile row before showing success and always re-enables the button after success or failure.
- Remaining before closure: verify actual profile edit/avatar/cover flows and linked account-page synchronization using separate authenticated accounts. Final Android/device/network checks remain at the platform-wide release gate. The rollback-only RLS test does not replace complete user-flow testing.

- Additional issue found during public-profile review: the five “show publicly” preferences are currently saved only in editable Auth user metadata, while another member's profile renderer cannot read that metadata. Therefore those switches do not yet control public display of country/work/gender/birth date/marital status.
- Prepared additive migration `supabase/migrations/202612310002_profile_visibility_settings.sql` to persist these flags on `profiles`, validate boolean values, and preserve existing metadata choices. The migration was executed inside a transaction against Supabase to verify it parses/applies, then rolled back. It is NOT applied to the live schema. Frontend wiring is intentionally waiting for explicit approval to apply this production schema migration.


## Profile visibility implementation update — 31 Dec 2026
- Applied to live Supabase:
  - `202612310002_profile_visibility_settings.sql`: persisted JSONB visibility preferences with a validated five-boolean shape; verified the column, default, and validated constraint.
  - `202612310003_profile_details_visibility_rpc.sql`: added SECURITY DEFINER `nexora_profile_details(uuid)`, fixed empty search_path, callable by authenticated only; verified live function grants (authenticated EXECUTE true, anon false).
- Frontend on the development branch now reads own/member sensitive details through `nexora_profile_details`; base profile queries omit the five sensitive fields. The public profile renderer displays only non-null fields returned by the RPC.
- Live Supabase rollback-only behavior test `supabase/tests/nexora_profile_details_visibility_rpc_smoke.sql` passed all four cases: hidden fields return null to non-owner; owner can read all fields; explicitly enabled fields are returned to another member on a public profile; private profile is denied. Test fixture values and profile changes were rolled back.
- Live Supabase rollback-only permission test `supabase/tests/nexora_profile_column_privileges_smoke.sql` passed: after simulated revocation, authenticated cannot SELECT country or birth date, while safe id and profile_visibility remain selectable. Its transaction was rolled back.
- Deployment-gated migration `202612310004_profile_sensitive_column_select_lock.sql` is prepared but NOT applied. It revokes table-wide SELECT and grants only safe profile columns. It must be applied only after the RPC-based frontend is deployed; applying it before that would break the currently served frontend, which still queries sensitive columns directly.
- Latest verified frontend CI: NEXORA validation Run 393 passed; dedicated profile regression Run 14 passed. AI runtime policy workflow Run 115 and JS syntax Run 743 passed on the preceding code commit before the latest test-only change.
- Remaining to close section 1: deployment of the RPC-based frontend and then application of migration 004; separate authenticated-account tests of profile editing and linked-page sync; avatar and cover upload/reload checks. Android/device checks remain deferred to the final release gate. Therefore section 1 remains IN PROGRESS, not CLOSED.

- Latest validation after recording the visibility work: NEXORA validation Run 396 passed on the documentation/test head; profile regression Run 14 passed on the frontend/test head. The code-specific frontend validation Run 393 passed; AI runtime tests Run 115 and JavaScript syntax Run 743 passed on the immediately preceding frontend code commit.
- Important live-state boundary: migrations 002 and 003 are applied, but migration 004 is not. Until the RPC-based frontend is deployed and migration 004 is applied, authenticated clients may still query the five sensitive columns directly from public profiles despite the public UI honoring the flags. Do not describe field privacy as fully enforced at the REST/column-permission layer yet.

- Additional rollback-only owner-write test `supabase/tests/nexora_profile_visibility_update_rls_smoke.sql` passed: a non-owner update affected 0 rows; the profile owner update affected 1 row, even while simulating the proposed sensitive-column SELECT lock. All changes rolled back.

## Profile cover persistence update — 31 Dec 2026
- Applied live additive migration `202612310005_profile_cover_url.sql`; verified `public.profiles.cover_url` exists.
- Updated development frontend: cover upload now writes the URL to the authenticated user's `profiles.cover_url` row and checks that the row was updated; profile load restores the cover from that row; member profile reads include and display the cover; linked page cover is synchronized on cover upload and on profile save.
- Updated deployment-gated migration 004 safe SELECT grant to include `cover_url`, so this field remains readable after column-level privacy hardening.
- Rollback-only live SQL behavior test passed: non-owner cover update affected 0 rows; owner cover update affected 1 row. Test data was rolled back.
- Storage policy inspection confirmed authenticated upload to `public-media` is restricted to the caller's own top-level user folder. The bucket is public-read; no live image file was uploaded during this check.
- CI on commit `5f1d8425d426967bb640b60734502a850328607d`: profile regression Run 18 passed; NEXORA validation Run 405 passed. JavaScript syntax Run 745 and AI runtime policy Run 117 passed on preceding functional commit `41a4b7d3464b03cf2c4605a1f69b9990bac0f0fd`.
- The failed profile regression Run 17 and validation Run 404 were on the prior commit before the test assertion was updated; the corrected latest runs pass.
- Still not tested with real authenticated sessions: uploading an actual avatar/cover file, reload on a second device/session, and linked-page synchronization end-to-end. No deployment to production has occurred. Migration 004 remains unapplied until the RPC-based frontend is deployed.


## Profile save reliability update — 31 Dec 2026
- Fixed partial-success reporting in the profile save flow: after the `profiles` upsert succeeds, a linked `nexora_pages` synchronization error is now reported separately and no longer falsely claims the profile save itself failed. The save button is always re-enabled in `finally`.
- Fixed cover upload messaging similarly: a successful `profiles.cover_url` save is retained and the UI explicitly reports a separate linked-page sync failure rather than treating the profile cover write as failed.
- Dedicated profile regression Run 20 (`53037412671`) passed on commit `8dc2e2435228e0fb7a2884d9d478320f8dbd3dda`.
- NEXORA validation Run 409 (`53037412596`) passed on the same commit.
- These are source/CI checks only. They do not prove real image upload, storage object creation, reload, or linked-page E2E behavior. Section 1 remains IN PROGRESS; no production deployment or merge occurred.

- Re-ran the rollback-only column-grant simulation against live Supabase after adding `cover_url` to the safe-column list: passed. Result inside the rolled-back simulation: private `country` and `profile_birth_date` SELECT=false; safe `id`, `profile_visibility`, and `cover_url` SELECT=true.
- Re-checked actual live grants after rollback: `authenticated` can still SELECT `country`, `profile_birth_date`, and `cover_url`. This confirms the simulation did not persist and migration 004 remains unapplied as intended. The privacy hardening gap is still open until the frontend deployment and coordinated migration are explicitly authorized and completed.

## Confirmed-write hardening — 31 Dec 2026
- The main profile edit handler now requires a returned `profiles.id` after upsert before reporting the profile save as successful. The initial profile-setup wizard also verifies its upsert response.
- Linked page profile and cover synchronization now request the updated page `id`; a missing matching row is reported as a sync warning rather than silently treated as success. Both updates remain scoped by `linked_profile_id` and `owner_id`.
- `loadProfile()` now surfaces base profile query errors instead of continuing with partial data.
- The first regression attempt on commit `55ebff9729a1716b6347222e33253754fc149e43` failed because the source assertion exposed that the main profile-save upsert had not yet been changed (the prior edit affected the setup wizard instead). Corrected on commit `043406ad3957bd6ac3dd95b338e9df54fdc82f0e`.
- Corrected commit CI passed: profile regression Run 23 (`53037778152`), NEXORA validation Run 414 (`53037778179`), JavaScript syntax Run 749 (`53037778357`), and AI runtime policy Run 121 (`53037778164`).
- No real authenticated user session, actual image upload, or linked-page live E2E test has been performed. Section 1 remains IN PROGRESS and 0/15 sections are closed.


## Live profile privacy regression rerun — 31 Dec 2026
- Re-executed `nexora_profile_details_visibility_rpc_smoke.sql` against the live Supabase project in a rollback-only transaction: passed all four cases (hidden fields withheld from non-owner; owner reads all; enabled fields visible on public profile; private account details denied).
- Re-executed `nexora_profile_visibility_update_rls_smoke.sql` rollback-only: non-owner update affected 0 rows; owner update affected 1 row.
- Re-executed `nexora_profile_column_privileges_smoke.sql` rollback-only: simulated safe columns were readable and sensitive columns were not. After rollback, queried actual live grants and confirmed `authenticated` still has SELECT on `country`, `profile_birth_date`, and `cover_url`; migration 004 remains unapplied and the direct-REST privacy gap is still open.
- These database tests do not replace authenticated browser tests. Real avatar/cover file upload, reload, and linked-page end-to-end synchronization remain unverified; no production deployment or merge was performed.


## Isolated profile frontend release and column lock — 31 Dec 2026
- Created release branch `release/profile-privacy-isolated` directly from production `main`; the release PR contained only `index.html`, the focused profile regression script, and its dedicated workflow. It did not include the 325-commit development branch.
- PR #23 merged as squash commit `f2107c62db271402b0cd517502983bbf3d265f1a`.
- Pre-merge checks: NEXORA validation Run 424 passed; focused profile release validation Run 4 passed after correcting the test harness to skip the JSON-LD data script; the focused run checked syntax of 25 executable inline script blocks and asserted safe profile projection, RPC use, cover persistence, profile-save confirmation, and profile-visibility persistence.
- GitHub Pages deployment Run 892 (`53040309674`) completed successfully for the isolated production commit. NEXORA validation and Android readiness checks also passed; JavaScript syntax check Run `53040309668` completed successfully.
- Applied deployment-gated migration `profile_sensitive_column_select_lock` to live Supabase only after the Pages deployment succeeded.
- Post-migration privilege query passed: authenticated has no table-wide SELECT; safe columns `id`, `display_name`, `cover_url`, and `profile_visibility` remain selectable; sensitive `country`, `profile_birth_date`, `profile_gender`, and `profile_marital_status` are not selectable. The `anon` role exists.
- Re-ran live rollback-only RPC behavior tests: hidden details returned null to non-owner, owner could read all, explicitly enabled details were returned on public profiles, and private profile details were denied. Owner-only visibility update test passed (non-owner affected 0 rows; owner affected 1 row).
- Remaining unverified: authenticated browser tests with two real user sessions, actual avatar/cover upload and reload, and linked-page cover synchronization. Public site could not be opened by the available web viewer, so successful Pages deployment is confirmed from GitHub Actions but browser rendering is not independently confirmed here.
- Section 1 remains IN PROGRESS; do not close until those user-session and media E2E tests pass. Overall register remains 0/15 closed, 15 remaining.


## Record correction after isolated production release — 31 Dec 2026
The earlier entries above that say migration 004 is unapplied, the frontend is not deployed, or authenticated users can still directly SELECT sensitive profile columns are historical snapshots and are superseded by this section. Current verified live state:
- Isolated frontend release commit: `f2107c62db271402b0cd517502983bbf3d265f1a`; GitHub Pages deploy run `53040309674` completed successfully. The deploy job's checkout, Pages setup, artifact upload, and deploy steps all report success.
- Migration `profile_sensitive_column_select_lock` is applied to the live Supabase project.
- Fresh live privilege check: authenticated table-wide SELECT=false; safe `id` and `cover_url` SELECT=true; sensitive `country` and `profile_birth_date` SELECT=false; anon SELECT on `country`=false.
- Fresh live function check: `nexora_profile_details(uuid)` exists; authenticated EXECUTE=true; anon EXECUTE=false.
- Fresh live storage check: `public-media` is public-read, with a 50 MiB limit; authenticated uploads are restricted by the storage policy to the caller's own user folder.
- Fresh policy inspection confirms profile row SELECT is gated by `nexora_can_view_profile(id)`, and profile UPDATE is gated by `auth.uid()=id`.
- Remaining closure blockers are unchanged: real browser sessions for two accounts; actual avatar and cover upload followed by reload; and end-to-end linked-page cover synchronization. These cannot be honestly marked passed without an authenticated browser session and a real uploaded image.
