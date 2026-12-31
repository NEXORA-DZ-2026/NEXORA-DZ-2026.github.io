CREATE TABLE public.nexora_ai_chat_usage (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  minute_bucket timestamptz NOT NULL,
  minute_count integer NOT NULL DEFAULT 0 CHECK (minute_count >= 0),
  day_bucket date NOT NULL,
  day_count integer NOT NULL DEFAULT 0 CHECK (day_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.nexora_ai_chat_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nexora_ai_chat_usage FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.nexora_ai_chat_usage TO authenticated;

CREATE POLICY nexora_ai_usage_read_own
ON public.nexora_ai_chat_usage
FOR SELECT TO authenticated
USING ((select auth.uid()) = user_id);

CREATE POLICY nexora_ai_usage_insert_own
ON public.nexora_ai_chat_usage
FOR INSERT TO authenticated
WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY nexora_ai_usage_update_own
ON public.nexora_ai_chat_usage
FOR UPDATE TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.nexora_ai_usage_counter_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_minute timestamptz := date_trunc('minute', clock_timestamp());
  v_day date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.minute_bucket := v_minute;
    NEW.minute_count := 1;
    NEW.day_bucket := v_day;
    NEW.day_count := 1;
    NEW.updated_at := v_now;
  ELSE
    NEW.user_id := OLD.user_id;
    NEW.minute_count := CASE
      WHEN OLD.minute_bucket = v_minute THEN OLD.minute_count + 1
      ELSE 1
    END;
    NEW.minute_bucket := v_minute;
    NEW.day_count := CASE
      WHEN OLD.day_bucket = v_day THEN OLD.day_count + 1
      ELSE 1
    END;
    NEW.day_bucket := v_day;
    NEW.updated_at := v_now;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.nexora_ai_usage_counter_guard() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER nexora_ai_usage_counter_guard_trigger
BEFORE INSERT OR UPDATE ON public.nexora_ai_chat_usage
FOR EACH ROW EXECUTE FUNCTION public.nexora_ai_usage_counter_guard();

COMMENT ON TABLE public.nexora_ai_chat_usage IS
'Per-user NEXORA AI chat usage counters. Users may upsert only their own row; a trigger owns and monotonically increments the counters so clients cannot reset quota.';
