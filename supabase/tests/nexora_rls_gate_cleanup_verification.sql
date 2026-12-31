-- Read-only verification of NEXORA's verification-gate RLS policies.
-- PostgreSQL combines PERMISSIVE policies with OR and RESTRICTIVE policies
-- with AND. These gates are expected to be RESTRICTIVE and must not be removed.

DO $$
DECLARE
  v_gate_count integer;
  v_wrong_mode_count integer;
  v_fcm_own_policy integer;
  v_public_rls_off integer;
BEGIN
  SELECT count(*) INTO v_gate_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (
      policyname LIKE 'nx_gate\_%' ESCAPE '\'
      OR policyname LIKE 'nexora_fcm_verified_gate\_%' ESCAPE '\'
    );

  IF v_gate_count <> 76 THEN
    RAISE EXCEPTION 'FAIL: expected 76 reviewed verification gates, found %', v_gate_count;
  END IF;

  SELECT count(*) INTO v_wrong_mode_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (
      policyname LIKE 'nx_gate\_%' ESCAPE '\'
      OR policyname LIKE 'nexora_fcm_verified_gate\_%' ESCAPE '\'
    )
    AND permissive <> 'RESTRICTIVE';

  IF v_wrong_mode_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: % verification gates are not RESTRICTIVE', v_wrong_mode_count;
  END IF;

  SELECT count(*) INTO v_fcm_own_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'nexora_fcm_device_tokens'
    AND policyname = 'Users manage their own FCM tokens'
    AND cmd = 'ALL'
    AND qual LIKE '%auth.uid()%user_id%'
    AND with_check LIKE '%auth.uid()%user_id%';

  IF v_fcm_own_policy <> 1 THEN
    RAISE EXCEPTION 'FAIL: expected owner-scoped FCM token policy is missing';
  END IF;

  SELECT count(*) INTO v_public_rls_off
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r','p')
    AND NOT c.relrowsecurity;

  IF v_public_rls_off <> 0 THEN
    RAISE EXCEPTION 'FAIL: % public tables have RLS disabled', v_public_rls_off;
  END IF;

  RAISE NOTICE 'PASS: all 76 verification gates are RESTRICTIVE; FCM token policy is owner-scoped; public tables retain RLS.';
END
$$;
