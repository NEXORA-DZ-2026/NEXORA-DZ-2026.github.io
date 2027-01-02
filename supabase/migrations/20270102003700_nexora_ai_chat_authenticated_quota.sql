CREATE OR REPLACE FUNCTION public.nexora_reserve_ai_chat(p_user_id uuid)
RETURNS TABLE(allowed boolean, minute_count integer, day_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_role text := current_setting('request.jwt.claim.role', true);
  v_now timestamptz := clock_timestamp();
  v_minute_bucket timestamptz := date_trunc('minute', v_now);
  v_day_bucket date := (v_now AT TIME ZONE 'UTC')::date;
  v_minute integer;
  v_day integer;
BEGIN
  IF v_role = 'service_role' THEN
    NULL;
  ELSIF v_role = 'authenticated' AND auth.uid() = p_user_id THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'quota_caller_not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id_required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.nexora_ai_chat_usage(
    user_id, minute_bucket, minute_count, day_bucket, day_count, updated_at
  )
  VALUES (p_user_id, v_minute_bucket, 1, v_day_bucket, 1, v_now)
  ON CONFLICT (user_id) DO UPDATE
    SET minute_count = CASE
          WHEN public.nexora_ai_chat_usage.minute_bucket = v_minute_bucket
          THEN public.nexora_ai_chat_usage.minute_count + 1
          ELSE 1
        END,
        minute_bucket = v_minute_bucket,
        day_count = CASE
          WHEN public.nexora_ai_chat_usage.day_bucket = v_day_bucket
          THEN public.nexora_ai_chat_usage.day_count + 1
          ELSE 1
        END,
        day_bucket = v_day_bucket,
        updated_at = v_now
  RETURNING public.nexora_ai_chat_usage.minute_count,
            public.nexora_ai_chat_usage.day_count
  INTO v_minute, v_day;

  RETURN QUERY SELECT (v_minute <= 10 AND v_day <= 100), v_minute, v_day;
END;
$function$;

REVOKE ALL ON FUNCTION public.nexora_reserve_ai_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nexora_reserve_ai_chat(uuid) TO authenticated, service_role;
