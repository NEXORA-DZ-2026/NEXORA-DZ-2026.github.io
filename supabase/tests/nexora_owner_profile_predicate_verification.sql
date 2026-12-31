-- Rollback-safe verification for nexora_is_delivery_owner_profile.
-- Run in a disposable database or within a transaction that is always rolled back.
BEGIN;

CREATE OR REPLACE FUNCTION public.nexora_is_delivery_owner_profile(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.nexora_delivery_owner o
      WHERE o.singleton_id = true
        AND o.owner_user_id = p_user_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.conversation_members mine
      JOIN public.conversation_members target
        ON target.conversation_id = mine.conversation_id
      JOIN public.conversations c
        ON c.id = mine.conversation_id
      WHERE mine.user_id = auth.uid()
        AND target.user_id = p_user_id
        AND c.is_group = false
    );
$function$;

DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.nexora_is_delivery_owner_profile(uuid)'::regprocedure)
  INTO v_def;

  IF position('auth.uid() IS NOT NULL' in v_def) = 0 THEN
    RAISE EXCEPTION 'FAIL: caller authentication guard missing';
  END IF;
  IF position('conversation_members' in v_def) = 0
     OR position('c.is_group = false' in v_def) = 0 THEN
    RAISE EXCEPTION 'FAIL: direct-conversation membership scope missing';
  END IF;
  IF position('nexora_delivery_owner' in v_def) = 0 THEN
    RAISE EXCEPTION 'FAIL: canonical owner lookup missing';
  END IF;
  IF (SELECT prosecdef FROM pg_proc
      WHERE oid='public.nexora_is_delivery_owner_profile(uuid)'::regprocedure) IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL: SECURITY DEFINER property changed';
  END IF;
  IF (SELECT proconfig FROM pg_proc
      WHERE oid='public.nexora_is_delivery_owner_profile(uuid)'::regprocedure)
      IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'FAIL: fixed empty search_path changed';
  END IF;
  IF has_function_privilege('anon','public.nexora_is_delivery_owner_profile(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: anon unexpectedly has EXECUTE';
  END IF;
  IF NOT has_function_privilege('authenticated','public.nexora_is_delivery_owner_profile(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated EXECUTE grant unexpectedly missing';
  END IF;
END;
$$;

ROLLBACK;
