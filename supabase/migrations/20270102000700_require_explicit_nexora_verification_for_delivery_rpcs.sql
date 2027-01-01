-- Require an explicit NEXORA verification claim in SECURITY DEFINER delivery RPCs.
-- Missing claims must not be treated as verified; this closes the legacy fail-open path.
-- Public tracking/payment entry points remain callable anonymously where intentionally granted:
-- this guard only applies when auth.uid() is present in the existing function bodies.

DO $migration$
DECLARE
  r record;
  v_definition text;
  v_original text;
  v_changed integer := 0;
  v_remaining integer;
BEGIN
  FOR r IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND (
        p.proname ILIKE '%delivery%'
        OR p.proname ILIKE '%courier%'
        OR p.proname ILIKE '%baridimob%'
      )
      AND pg_get_functiondef(p.oid) ~* $$nexora_verified'\)::boolean,\s*true$$
  LOOP
    v_original := pg_get_functiondef(r.oid);
    v_definition := regexp_replace(
      v_original,
      $re$(nexora_verified'\)::boolean,\s*)true$re$,
      '\1false',
      'gi'
    );

    IF v_definition = v_original THEN
      RAISE EXCEPTION 'Could not harden verification fallback for function OID %', r.oid;
    END IF;

    EXECUTE v_definition;
    v_changed := v_changed + 1;
  END LOOP;

  IF v_changed <> 52 THEN
    RAISE EXCEPTION 'Expected to harden 52 delivery RPCs, but changed %', v_changed;
  END IF;

  SELECT count(*)
  INTO v_remaining
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef
    AND (
      p.proname ILIKE '%delivery%'
      OR p.proname ILIKE '%courier%'
      OR p.proname ILIKE '%baridimob%'
    )
    AND pg_get_functiondef(p.oid) ~* $$nexora_verified'\)::boolean,\s*true$$;

  IF v_remaining <> 0 THEN
    RAISE EXCEPTION 'Delivery RPCs still contain % fail-open verification guards', v_remaining;
  END IF;
END
$migration$;
