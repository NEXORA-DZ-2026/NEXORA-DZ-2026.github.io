#!/usr/bin/env bash
set -euo pipefail

: "${NEXORA_AUTH_TEST_DATABASE_URL:?NEXORA_AUTH_TEST_DATABASE_URL is required}"
command -v docker >/dev/null

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cat > "$work/bootstrap.sql" <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN
    CREATE ROLE supabase_auth_admin NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$$;
SQL

cat > "$work/source.sql" <<'SQL'
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE NOT NULL,
  encrypted_password text NOT NULL
);
CREATE TABLE auth.identities (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id),
  provider text NOT NULL,
  provider_id text NOT NULL,
  UNIQUE (provider, provider_id)
);
GRANT USAGE ON SCHEMA auth TO supabase_auth_admin;
GRANT SELECT ON ALL TABLES IN SCHEMA auth TO supabase_auth_admin;
INSERT INTO auth.users VALUES
  ('00000000-0000-4000-8000-000000000001',
   'fixture@nexora.invalid', 'synthetic-hash-only');
INSERT INTO auth.identities VALUES
  ('00000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000001',
   'email', 'fixture@nexora.invalid');
SQL

cat > "$work/rehearsal.sh" <<'INNER'
#!/usr/bin/env bash
set -euo pipefail
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f /work/bootstrap.sql
createdb --maintenance-db="$TEST_DATABASE_URL" auth_export_source
createdb --maintenance-db="$TEST_DATABASE_URL" auth_export_target
SOURCE_URL="${TEST_DATABASE_URL%/*}/auth_export_source"
TARGET_URL="${TEST_DATABASE_URL%/*}/auth_export_target"
psql "$SOURCE_URL" -v ON_ERROR_STOP=1 -f /work/source.sql
pg_dump --dbname="$SOURCE_URL" --schema=auth --no-owner --format=plain --file=/work/auth-schema.sql
test -s /work/auth-schema.sql
grep -Eq "^CREATE SCHEMA auth;" /work/auth-schema.sql
grep -Eq "CREATE TABLE auth\\.(users|identities)" /work/auth-schema.sql
psql "$TARGET_URL" --set ON_ERROR_STOP=1 --file=/work/auth-schema.sql
restored_users="$(psql "$TARGET_URL" -Atqc "SELECT count(*) FROM auth.users WHERE id = '00000000-0000-4000-8000-000000000001'")"
restored_identities="$(psql "$TARGET_URL" -Atqc "SELECT count(*) FROM auth.identities WHERE user_id = '00000000-0000-4000-8000-000000000001'")"
if [[ "$restored_users" != 1 || "$restored_identities" != 1 ]]; then
  echo "Synthetic Auth schema restore verification failed." >&2
  exit 1
fi
if ! psql "$TARGET_URL" -Atqc "SELECT has_table_privilege('supabase_auth_admin', 'auth.users', 'SELECT')" | grep -Fxq t; then
  echo "Synthetic Auth ACL restore verification failed." >&2
  exit 1
fi
if ! psql "$TARGET_URL" -Atqc "SELECT has_schema_privilege('supabase_auth_admin', 'auth', 'USAGE')" | grep -Fxq t; then
  echo "Synthetic Auth schema ACL restore verification failed." >&2
  exit 1
fi
restored_fk="$(psql "$TARGET_URL" -Atqc "SELECT count(*) FROM pg_constraint WHERE conrelid = 'auth.identities'::regclass AND confrelid = 'auth.users'::regclass AND contype = 'f'")"
if [[ "$restored_fk" != 1 ]]; then
  echo "Synthetic Auth identity foreign-key restore verification failed." >&2
  exit 1
fi
restored_unique="$(psql "$TARGET_URL" -Atqc "SELECT count(*) FROM pg_constraint WHERE conrelid = 'auth.users'::regclass AND contype = 'u'")"
if [[ "$restored_unique" != 1 ]]; then
  echo "Synthetic Auth unique-constraint restore verification failed." >&2
  exit 1
fi
echo "Synthetic PostgreSQL 17 Auth-schema dump/restore, identity FK, unique constraint, and schema/table ACL checks passed."
INNER

docker run --rm --network host \
  -e TEST_DATABASE_URL="$NEXORA_AUTH_TEST_DATABASE_URL" \
  -v "$work:/work" \
  postgres:17 bash /work/rehearsal.sh
