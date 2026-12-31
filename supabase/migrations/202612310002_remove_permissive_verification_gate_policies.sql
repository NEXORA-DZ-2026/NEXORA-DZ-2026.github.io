-- Remove permissive "verification gate" policies that bypass row ownership.
-- PostgreSQL combines permissive RLS policies with OR. A policy such as
-- (nexora_verified OR is_owner) therefore grants every verified account access
-- to every row in the table, regardless of narrower owner/member policies.
--
-- The existing table-specific policies remain in place. For five legacy/server-
-- managed tables with no other client policy, API roles have no table DML grants;
-- service_role/server code continues to operate as before.
--
-- This migration is intentionally scoped to the known generated policy prefixes.
-- It does not change table data, table grants, or production service configuration.

DO $$
DECLARE
  r record;
  v_removed integer := 0;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        policyname LIKE 'nx_gate\_%' ESCAPE '\'
        OR policyname LIKE 'nexora_fcm_verified_gate\_%' ESCAPE '\'
      )
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      r.policyname,
      r.schemaname,
      r.tablename
    );
    v_removed := v_removed + 1;
  END LOOP;

  IF v_removed <> 76 THEN
    RAISE EXCEPTION
      'Expected to remove 76 reviewed permissive gate policies, removed %; aborting migration',
      v_removed;
  END IF;
END
$$;

DO $$
DECLARE
  v_remaining integer;
BEGIN
  SELECT count(*) INTO v_remaining
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (
      policyname LIKE 'nx_gate\_%' ESCAPE '\'
      OR policyname LIKE 'nexora_fcm_verified_gate\_%' ESCAPE '\'
    );

  IF v_remaining <> 0 THEN
    RAISE EXCEPTION 'Security migration incomplete: % permissive gate policies remain', v_remaining;
  END IF;
END
$$;
