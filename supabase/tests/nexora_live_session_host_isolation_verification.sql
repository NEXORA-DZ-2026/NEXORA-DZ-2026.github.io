-- Live-session host isolation verification.
-- Uses three existing auth users and synthetic live sessions.
-- Entire test always rolls back; no production live session is touched.

BEGIN;
DO $test$
DECLARE
  v_host uuid;
  v_other_host uuid;
  v_target uuid;
  v_session_a uuid := gen_random_uuid();
  v_session_b uuid := gen_random_uuid();
  v_session_c uuid := gen_random_uuid();
  v_status text;
  v_ended timestamptz;
  v_raised boolean;
BEGIN
  SELECT id INTO v_host FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO v_other_host FROM auth.users
  WHERE id <> v_host ORDER BY created_at LIMIT 1;
  SELECT id INTO v_target FROM auth.users
  WHERE id NOT IN (v_host,v_other_host) ORDER BY created_at LIMIT 1;

  IF v_host IS NULL OR v_other_host IS NULL OR v_target IS NULL THEN
    RAISE EXCEPTION 'TEST_SETUP_FAIL: three existing auth users required';
  END IF;

  INSERT INTO public.nexora_live_sessions(id,host_id,title,status)
  VALUES
    (v_session_a,v_host,'NEXORA host isolation test A','live'),
    (v_session_b,v_other_host,'NEXORA host isolation test B','live'),
    (v_session_c,v_host,'NEXORA host isolation test C','live');

  -- Other host cannot end or administer the first host's session.
  PERFORM set_config('request.jwt.claim.sub',v_other_host::text,true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub',v_other_host::text,'role','authenticated')::text,true);

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_live_end(v_session_a);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-host ended another host session'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_live_block_user(v_session_a,v_target);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-host blocked user in another session'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_live_demote_guest(v_session_a,v_target);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-host demoted guest in another session'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_live_invite_guest(v_session_a,v_target);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-host invited guest to another session'; END IF;

  SELECT status,ended_at INTO v_status,v_ended
  FROM public.nexora_live_sessions WHERE id=v_session_a;
  IF v_status <> 'live' OR v_ended IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: unauthorized operation changed another session';
  END IF;

  -- A host can end their own session; this must not end any other host's session.
  PERFORM public.nexora_live_end(v_session_b);
  SELECT status INTO v_status FROM public.nexora_live_sessions WHERE id=v_session_b;
  IF v_status <> 'ended' THEN RAISE EXCEPTION 'FAIL: host could not end own session'; END IF;

  SELECT status INTO v_status FROM public.nexora_live_sessions WHERE id=v_session_a;
  IF v_status <> 'live' THEN RAISE EXCEPTION 'FAIL: ending one session affected another'; END IF;

  RAISE NOTICE 'PASS: cross-host end/block/demote/invite denied; own-session end allowed; other session unaffected';
END
$test$;
ROLLBACK;
