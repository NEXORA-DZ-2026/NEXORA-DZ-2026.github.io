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
