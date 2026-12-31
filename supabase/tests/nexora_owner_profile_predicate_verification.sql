-- Behavioral + structural verification for the owner-profile predicate.
-- Uses existing identities and synthetic conversation rows. Always rolls back.
-- Execute only in a transaction-capable test environment.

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
      SELECT 1 FROM public.nexora_delivery_owner o
      WHERE o.singleton_id = true AND o.owner_user_id = p_user_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.conversation_members mine
      JOIN public.conversation_members target
        ON target.conversation_id = mine.conversation_id
      JOIN public.conversations c ON c.id = mine.conversation_id
      WHERE mine.user_id = auth.uid()
        AND target.user_id = p_user_id
        AND c.is_group = false
    );
$function$;

DO $test$
DECLARE
  v_owner uuid;
  v_caller uuid;
  v_group_only_caller uuid;
  v_direct uuid := gen_random_uuid();
  v_group uuid := gen_random_uuid();
  v_result boolean;
  v_def text;
  v_cfg text[];
BEGIN
  SELECT owner_user_id INTO v_owner
  FROM public.nexora_delivery_owner WHERE singleton_id = true;

  SELECT id INTO v_caller FROM auth.users
  WHERE id <> v_owner ORDER BY created_at LIMIT 1;

  SELECT id INTO v_group_only_caller FROM auth.users
  WHERE id NOT IN (v_owner, v_caller) ORDER BY created_at LIMIT 1;

  IF v_owner IS NULL OR v_caller IS NULL OR v_group_only_caller IS NULL THEN
    RAISE EXCEPTION 'TEST_SETUP_FAIL: owner and two non-owner identities required';
  END IF;

  -- A user with no relationship cannot probe the owner UUID.
  PERFORM set_config('request.jwt.claim.sub',v_caller::text,true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub',v_caller::text,'role','authenticated')::text,true);
  SELECT public.nexora_is_delivery_owner_profile(v_owner) INTO v_result;
  IF v_result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FAIL: arbitrary owner UUID probe was not denied';
  END IF;

  -- Direct one-to-one participant is allowed to see the NEXORA label.
  INSERT INTO public.conversations(id,title,is_group,created_by)
  VALUES(v_direct,'NEXORA predicate test direct',false,v_caller);
  INSERT INTO public.conversation_members(conversation_id,user_id,role)
  VALUES(v_direct,v_caller,'member'),(v_direct,v_owner,'member');
  SELECT public.nexora_is_delivery_owner_profile(v_owner) INTO v_result;
  IF v_result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FAIL: direct conversation owner label was hidden';
  END IF;

  -- A different user who shares ONLY a group with the owner must not see it.
  INSERT INTO public.conversations(id,title,is_group,created_by)
  VALUES(v_group,'NEXORA predicate test group',true,v_group_only_caller);
  INSERT INTO public.conversation_members(conversation_id,user_id,role)
  VALUES(v_group,v_group_only_caller,'member'),(v_group,v_owner,'member');
  PERFORM set_config('request.jwt.claim.sub',v_group_only_caller::text,true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub',v_group_only_caller::text,'role','authenticated')::text,true);
  SELECT public.nexora_is_delivery_owner_profile(v_owner) INTO v_result;
  IF v_result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FAIL: group-only relationship exposed owner identity';
  END IF;

  SELECT pg_get_functiondef('public.nexora_is_delivery_owner_profile(uuid)'::regprocedure),
         proconfig
  INTO v_def,v_cfg
  FROM pg_proc
  WHERE oid='public.nexora_is_delivery_owner_profile(uuid)'::regprocedure;

  IF position('auth.uid() IS NOT NULL' in v_def)=0
     OR position('conversation_members' in v_def)=0
     OR position('c.is_group = false' in v_def)=0
     OR position('nexora_delivery_owner' in v_def)=0 THEN
    RAISE EXCEPTION 'FAIL: required predicate clauses missing';
  END IF;
  IF v_cfg IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'FAIL: empty search_path not preserved';
  END IF;
  IF has_function_privilege('anon','public.nexora_is_delivery_owner_profile(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: anon unexpectedly has EXECUTE';
  END IF;

  RAISE NOTICE 'PASS: arbitrary probe denied; direct chat allowed; group-only owner probe denied; security properties retained';
END
$test$;

ROLLBACK;
