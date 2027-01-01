-- Require verified accounts for staff price-setting RPCs.
-- Preserve the existing function bodies and insert the same verification gate
-- already used by the other delivery staff RPCs.
DO $migration$
DECLARE
  v_signature text;
  v_definition text;
  v_updated text;
  v_signatures text[] := ARRAY[
    'public.nexora_staff_set_delivery_price(uuid,numeric,numeric)',
    'public.nexora_staff_set_delivery_price_by_km(uuid,text,text,numeric)'
  ];
BEGIN
  FOREACH v_signature IN ARRAY v_signatures LOOP
    SELECT pg_get_functiondef(v_signature::regprocedure) INTO v_definition;
    IF v_definition IS NULL THEN
      RAISE EXCEPTION 'Function not found: %', v_signature;
    END IF;
    IF position('nexora_verified' in v_definition) > 0 THEN
      CONTINUE;
    END IF;
    v_updated := regexp_replace(
      v_definition,
      '\\mbegin\\M',
      'BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION ''Authentication required'' USING ERRCODE = ''42501'';
  END IF;
  IF auth.uid() <> ''3ec455f7-810c-42db-a51c-534393ba2856''::uuid
     AND COALESCE((auth.jwt() -> ''app_metadata'' ->> ''nexora_verified'')::boolean, true) = false THEN
    RAISE EXCEPTION ''Account verification required'' USING ERRCODE = ''42501'';
  END IF;',
      'i'
    );
    IF v_updated = v_definition THEN
      RAISE EXCEPTION 'Could not insert verification guard into %', v_signature;
    END IF;
    EXECUTE v_updated;
  END LOOP;
END
$migration$;
