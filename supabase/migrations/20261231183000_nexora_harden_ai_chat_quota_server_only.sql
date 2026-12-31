-- Harden NEXORA AI chat quota: clients must never write their own counters.
REVOKE ALL ON TABLE public.nexora_ai_chat_usage FROM anon, authenticated;
REVOKE ALL ON TABLE public.nexora_ai_chat_usage FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.nexora_reserve_ai_chat(p_user_id uuid)
RETURNS TABLE(allowed boolean, minute_count integer, day_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_role text := current_setting('request.jwt.claim.role', true);
  v_minute integer;
  v_day integer;
BEGIN
  IF v_role IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id_required' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.nexora_ai_chat_usage(user_id, minute_bucket, minute_count, day_bucket, day_count, updated_at)
  VALUES (p_user_id, date_trunc('minute', clock_timestamp()), 1,
          (clock_timestamp() AT TIME ZONE 'UTC')::date, 1, clock_timestamp())
  ON CONFLICT (user_id) DO UPDATE SET updated_at = clock_timestamp()
  RETURNING public.nexora_ai_chat_usage.minute_count,
            public.nexora_ai_chat_usage.day_count
  INTO v_minute, v_day;
  RETURN QUERY SELECT (v_minute <= 10 AND v_day <= 100), v_minute, v_day;
END;
$function$;
REVOKE ALL ON FUNCTION public.nexora_reserve_ai_chat(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nexora_reserve_ai_chat(uuid) TO service_role;
