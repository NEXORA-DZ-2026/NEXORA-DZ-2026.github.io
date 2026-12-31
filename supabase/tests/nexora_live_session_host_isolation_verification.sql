-- Live-session host isolation verification.
-- Uses two existing auth users and two synthetic live sessions.
-- The entire test always rolls back; no production live session is touched.

BEGIN;
DO $test$
DECLARE
  v_host uuid;
  v_other_host uuid;
  v_session_a uuid := gen_random_uuid();
  v_session_b uuid := gen_random_uuid();
  v_status text;
  v_ended timestamptz;
BEGIN
  SELECT id INTO v_host FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO v_other_host FROM auth.users
  WHERE id <> v_host ORDER BY created_at LIMIT 1;

  IF v_host IS NULL OR v_other_host IS NULL THEN
    RAISE EXCEPTION 'TEST_SETUP_FAIL: two existing auth users required';
  END IF;

  INSERT INTO public.nexora_live_sessions(id,host_id,title,status)
  VALUES
    (v_session_a,v_host,'NEXORA host isolation test A','live'),
    (v_session_b,v_other_host,'NEXORA host isolation test B','live');

  -- A host cannot end another host's live session.
  PERFORM set_config('request.jwt.claim.sub',v_other_host::text,true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub',v_other_host::text,'role','authenticated')::text,true);

  BEGIN
    PERFORM public.nexora_live_end(v_session_a);
    RAISE EXCEPTION 'FAIL: non-host ended another host session';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAIL:%' THEN RAISE; END IF;
  END;

  SELECT status,ended_at INTO v_status,v_ended
  FROM public.nexora_live_sessions WHERE id=v_session_a;
  IF v_status <> 'live' OR v_ended IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: non-host changed another session';
  END IF;

  -- The same user may end only their own session.
  PERFORM public.nexora_live_end(v_session_b);
  SELECT status INTO v_status
  FROM public.nexora_live_sessions WHERE id=v_session_b;
  IF v_status <> 'ended' THEN
    RAISE EXCEPTION 'FAIL: host could not end own session';
  END IF;

  -- Ending one session must not affect another host's session.
  SELECT status INTO v_status
  FROM public.nexora_live_sessions WHERE id=v_session_a;
  IF v_status <> 'live' THEN
    RAISE EXCEPTION 'FAIL: one host action affected another host session';
  END IF;

  RAISE NOTICE 'PASS: cross-host end denied; own-session end allowed; other session unaffected';
END
$test$;
ROLLBACK;
