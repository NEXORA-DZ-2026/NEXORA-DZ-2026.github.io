-- Disposable PostgreSQL regression fixture. Synthetic rows only; never targets Supabase.
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;

DROP TABLE IF EXISTS public.nexora_rls_gate_fixture;
CREATE TABLE public.nexora_rls_gate_fixture (
  id integer PRIMARY KEY,
  owner_id uuid NOT NULL,
  payload text NOT NULL
);
INSERT INTO public.nexora_rls_gate_fixture VALUES
  (1, '10000000-0000-4000-8000-000000000001', 'account-a-private'),
  (2, '20000000-0000-4000-8000-000000000002', 'account-b-private');

ALTER TABLE public.nexora_rls_gate_fixture ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public, auth TO authenticated;
GRANT SELECT, UPDATE ON public.nexora_rls_gate_fixture TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.jwt() TO authenticated;

-- Deliberately reproduce the unsafe permissive-policy composition.
CREATE POLICY owner_select ON public.nexora_rls_gate_fixture
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid());
CREATE POLICY nx_gate_all ON public.nexora_rls_gate_fixture
  FOR ALL TO authenticated
  USING (
    COALESCE((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false)
    OR owner_id = auth.uid()
  )
  WITH CHECK (
    COALESCE((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false)
    OR owner_id = auth.uid()
  );

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);
SELECT set_config('request.jwt.claims', '{"app_metadata":{"nexora_verified":true}}', false);

DO $$
DECLARE visible_rows integer;
DECLARE changed_rows integer;
BEGIN
  SELECT count(*) INTO visible_rows FROM public.nexora_rls_gate_fixture;
  IF visible_rows <> 2 THEN
    RAISE EXCEPTION 'Expected vulnerable ALL gate to expose both synthetic rows; got %', visible_rows;
  END IF;

  UPDATE public.nexora_rls_gate_fixture
    SET payload = 'modified-by-account-a'
    WHERE owner_id = '20000000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS changed_rows = ROW_COUNT;
  IF changed_rows <> 1 THEN
    RAISE EXCEPTION 'Expected vulnerable ALL gate to permit cross-account UPDATE; got %', changed_rows;
  END IF;
END
$$;
RESET ROLE;

-- Replace the broad ALL policy with operation-specific gates that retain row ownership.
DROP POLICY nx_gate_all ON public.nexora_rls_gate_fixture;
CREATE POLICY nx_gate_select ON public.nexora_rls_gate_fixture
  FOR SELECT TO authenticated
  USING (
    COALESCE((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false)
    AND owner_id = auth.uid()
  );
CREATE POLICY nx_gate_update ON public.nexora_rls_gate_fixture
  FOR UPDATE TO authenticated
  USING (
    COALESCE((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false)
    AND owner_id = auth.uid()
  )
  WITH CHECK (
    COALESCE((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false)
    AND owner_id = auth.uid()
  );

SET ROLE authenticated;
DO $$
DECLARE visible_rows integer;
DECLARE changed_rows integer;
BEGIN
  SELECT count(*) INTO visible_rows FROM public.nexora_rls_gate_fixture;
  IF visible_rows <> 1 THEN
    RAISE EXCEPTION 'Hardened policies must expose only the caller-owned row; got %', visible_rows;
  END IF;

  UPDATE public.nexora_rls_gate_fixture
    SET payload = 'must-not-change'
    WHERE owner_id = '20000000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS changed_rows = ROW_COUNT;
  IF changed_rows <> 0 THEN
    RAISE EXCEPTION 'Hardened policies allowed cross-account UPDATE (% rows)', changed_rows;
  END IF;

  UPDATE public.nexora_rls_gate_fixture
    SET payload = 'account-a-updated-own-row'
    WHERE owner_id = '10000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS changed_rows = ROW_COUNT;
  IF changed_rows <> 1 THEN
    RAISE EXCEPTION 'Hardened policies blocked caller updating own row; got %', changed_rows;
  END IF;
END
$$;
RESET ROLE;

DO $$
BEGIN
  IF (SELECT payload FROM public.nexora_rls_gate_fixture WHERE id = 2) <> 'modified-by-account-a' THEN
    RAISE EXCEPTION 'Unexpected fixture state: vulnerable phase did not reproduce the cross-account update';
  END IF;
  IF (SELECT payload FROM public.nexora_rls_gate_fixture WHERE id = 1) <> 'account-a-updated-own-row' THEN
    RAISE EXCEPTION 'Expected own-row update to succeed under hardened policies';
  END IF;
END
$$;


-- Synthetic story visibility helper regression. Expected policy semantics:
-- owner always sees own story; public is visible to signed-in users;
-- friends visibility requires an accepted relationship; private is owner-only.
CREATE TABLE public.nexora_story_visibility_fixture (
  story_id integer PRIMARY KEY,
  owner_id uuid NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('public','friends','private'))
);
CREATE TABLE public.nexora_story_friend_fixture (
  owner_id uuid NOT NULL,
  viewer_id uuid NOT NULL,
  accepted boolean NOT NULL DEFAULT false,
  PRIMARY KEY (owner_id, viewer_id)
);
INSERT INTO public.nexora_story_visibility_fixture VALUES
 (1,'20000000-0000-4000-8000-000000000002','public'),
 (2,'20000000-0000-4000-8000-000000000002','friends'),
 (3,'20000000-0000-4000-8000-000000000002','private'),
 (4,'10000000-0000-4000-8000-000000000001','private');
INSERT INTO public.nexora_story_friend_fixture VALUES
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',true),
 ('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003',false);

CREATE OR REPLACE FUNCTION public.nexora_story_visibility_allowed(
  p_owner_id uuid, p_visibility text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
 SELECT auth.uid() IS NOT NULL AND (
   auth.uid() = p_owner_id
   OR p_visibility = 'public'
   OR (
     p_visibility = 'friends'
     AND EXISTS (
       SELECT 1 FROM public.nexora_story_friend_fixture f
       WHERE f.owner_id = p_owner_id
         AND f.viewer_id = auth.uid()
         AND f.accepted = true
     )
   )
 )
$$;
GRANT SELECT ON public.nexora_story_visibility_fixture,
                public.nexora_story_friend_fixture TO authenticated;
GRANT EXECUTE ON FUNCTION public.nexora_story_visibility_allowed(uuid,text) TO authenticated;

SET ROLE authenticated;
DO $$
DECLARE
  v_user_a uuid := '10000000-0000-4000-8000-000000000001';
  v_user_b uuid := '20000000-0000-4000-8000-000000000002';
  v_unrelated uuid := '30000000-0000-4000-8000-000000000003';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_user_a::text, false);
  IF NOT public.nexora_story_visibility_allowed(v_user_b,'public') THEN
    RAISE EXCEPTION 'Public story should be visible to authenticated viewer';
  END IF;
  IF NOT public.nexora_story_visibility_allowed(v_user_b,'friends') THEN
    RAISE EXCEPTION 'Accepted friend should see friends-only story';
  END IF;
  IF public.nexora_story_visibility_allowed(v_user_b,'private') THEN
    RAISE EXCEPTION 'Unrelated viewer must not see private story';
  END IF;
  IF NOT public.nexora_story_visibility_allowed(v_user_a,'private') THEN
    RAISE EXCEPTION 'Owner must see own private story';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_unrelated::text, false);
  IF public.nexora_story_visibility_allowed(v_user_b,'friends') THEN
    RAISE EXCEPTION 'Unaccepted relationship must not see friends-only story';
  END IF;
  IF public.nexora_story_visibility_allowed(v_user_b,'private') THEN
    RAISE EXCEPTION 'Unrelated user must not see private story';
  END IF;
END
$$;
RESET ROLE;

DROP FUNCTION public.nexora_story_visibility_allowed(uuid,text);
DROP TABLE public.nexora_story_friend_fixture;
DROP TABLE public.nexora_story_visibility_fixture;

DROP TABLE public.nexora_rls_gate_fixture;
DROP FUNCTION auth.uid();
DROP FUNCTION auth.jwt();
DROP SCHEMA auth;
