# Live Supabase schema snapshot — 2027-01-01

Read-only metadata snapshot from the live NEXORA Supabase project. No schema, data, auth, storage, function, policy, or provider configuration was changed.

## Coverage

Detailed metadata for `public` and `private`: relations and columns, constraints, indexes, RLS policies, function signatures/security attributes, and non-internal triggers. It excludes operational row data, auth users, secrets, function source bodies, and storage object contents. This JSON is **not executable migration SQL** and is not a restore artifact.

| Object | Captured |
|---|---:|
| Relations | 108 |
| Constraints | 515 |
| Indexes | 313 |
| RLS policies | 299 |
| Function signatures | 172 |
| Non-internal triggers | 32 |

## Critical RLS advisor finding — with privilege-context nuance

RLS is disabled on `private.nexora_phone_signup_attempts` and `private.nexora_verified_rpc_function_backup`.

The separate privilege check found:
- `anon` has no USAGE on `private` and no direct table privileges on either table.
- `authenticated` has schema USAGE on `private`, but no direct SELECT/INSERT/UPDATE/DELETE table privileges on either table.
- RLS is still a defense-in-depth gap. Privileged function owners or SECURITY DEFINER paths may access these objects.

No remediation was applied. Review dependencies and intended access first. Candidate DDL for a separately reviewed change only:

```sql
ALTER TABLE private.nexora_phone_signup_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.nexora_verified_rpc_function_backup ENABLE ROW LEVEL SECURITY;
```

Do not apply blindly: RLS without correct policies can block legitimate internal access.

## Next steps

1. Recover the original SQL for live migration names missing from the repository.
2. Reconcile version/name drift before generating any restore migration.
3. Restore and compare in an isolated PostgreSQL 17 environment.
4. Design the owned database migration only after behavioral and permission comparisons.

The companion JSON contains the captured metadata.
