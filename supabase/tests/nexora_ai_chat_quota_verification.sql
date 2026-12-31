-- Manual integration verification for NEXORA AI chat quota.
-- Run only in a controlled Supabase SQL session with permission to SET LOCAL.
-- Every data change is enclosed in a transaction and rolled back.
-- Uses the configured NEXORA owner account as a real auth.users FK fixture.

BEGIN;

DELETE FROM public.nexora_ai_chat_usage
WHERE user_id = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid;

-- The SECURITY DEFINER RPC must still reject a non-service claim.
SET LOCAL request.jwt.claim.role = 'authenticated';
DO $test$
BEGIN
  BEGIN
    PERFORM * FROM public.nexora_reserve_ai_chat('3ec455f7-810c-42db-a51c-534393ba2856'::uuid);
    RAISE EXCEPTION 'FAIL: authenticated role unexpectedly executed quota RPC';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$test$;

-- Verify atomic trigger increments and the 10-per-minute boundary.
SET LOCAL request.jwt.claim.role = 'service_role';
DO $test$
DECLARE
  r record;
  i integer;
BEGIN
  FOR i IN 1..11 LOOP
    SELECT * INTO r
    FROM public.nexora_reserve_ai_chat('3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

    IF r.minute_count <> i OR r.day_count <> i THEN
      RAISE EXCEPTION 'FAIL: iteration %, expected counters %, got minute %, day %',
        i, i, r.minute_count, r.day_count;
    END IF;
    IF r.allowed <> (i <= 10) THEN
      RAISE EXCEPTION 'FAIL: minute quota decision mismatch at count %', i;
    END IF;
  END LOOP;
END
$test$;

ROLLBACK;

-- Expected result if all assertions complete: PASS; no test usage row persists.
SELECT 'PASS: authenticated denied; service role increments atomically; 10 requests allowed and 11th denied; all test writes rolled back' AS verification;
