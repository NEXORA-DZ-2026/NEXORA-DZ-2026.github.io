-- NEXORA database security guardrails (read-only assertions).
-- Run only against an isolated test database or CI database.
-- This script does not change schema, grants, policies, or production settings.

DO $$
DECLARE
  v_public_rls_off integer;
  v_unsafe_definer integer;
  v_unreviewed_anon_definer integer;
BEGIN
  SELECT count(*) INTO v_public_rls_off
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r','p')
    AND NOT c.relrowsecurity;

  IF v_public_rls_off > 0 THEN
    RAISE EXCEPTION 'Security gate failed: % public tables have RLS disabled', v_public_rls_off;
  END IF;

  SELECT count(*) INTO v_unsafe_definer
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) setting
      WHERE setting = 'search_path=""'
    );

  IF v_unsafe_definer > 0 THEN
    RAISE EXCEPTION 'Security gate failed: % SECURITY DEFINER functions lack an empty fixed search_path', v_unsafe_definer;
  END IF;

  SELECT count(*) INTO v_unreviewed_anon_definer
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef
    AND has_function_privilege('anon', p.oid, 'EXECUTE')
    AND NOT (
      (p.proname = 'nexora_public_submit_recipient_baridimob_payment'
        AND pg_get_function_identity_arguments(p.oid) = 'p_tracking_code text, p_reference text')
      OR (p.proname = 'nexora_public_track_delivery_parcel'
        AND pg_get_function_identity_arguments(p.oid) = 'p_tracking_code text')
      OR (p.proname = 'nexora_public_track_merchant_parcel'
        AND pg_get_function_identity_arguments(p.oid) = 'p_tracking_code text')
      OR (p.proname = 'nexora_public_track_purchase'
        AND pg_get_function_identity_arguments(p.oid) = 'p_tracking_code text')
      OR (p.proname = 'nexora_record_app_install'
        AND pg_get_function_identity_arguments(p.oid) = 'p_install_id uuid, p_platform text')
    );

  IF v_unreviewed_anon_definer > 0 THEN
    RAISE EXCEPTION 'Security gate failed: % unreviewed anonymous SECURITY DEFINER functions', v_unreviewed_anon_definer;
  END IF;

  RAISE NOTICE 'NEXORA database guardrails passed. Public tables use RLS; SECURITY DEFINER functions have fixed search_path; anonymous privileged RPCs match the explicit review allowlist.';
END;
$$;
