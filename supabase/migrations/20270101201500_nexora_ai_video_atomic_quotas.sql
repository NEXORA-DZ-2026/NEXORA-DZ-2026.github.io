-- Atomic per-user quota enforcement for NEXORA AI video render jobs.
-- Initial guardrails: max 3 queued/active requests in a rolling 24h window,
-- and max 1 concurrently active request per owner. Adjust only with tested policy changes.

create or replace function public.nexora_create_ai_video_render_job(
  p_owner_id uuid,
  p_project_id uuid,
  p_idempotency_key text,
  p_prompt text,
  p_target_platform text,
  p_aspect_ratio text,
  p_duration_seconds integer,
  p_model_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.nexora_ai_video_render_jobs%rowtype;
  v_job public.nexora_ai_video_render_jobs%rowtype;
  v_recent_count integer;
  v_active_count integer;
begin
  if p_owner_id is null
     or p_idempotency_key is null
     or char_length(p_idempotency_key) < 8
     or char_length(p_idempotency_key) > 128
     or p_prompt is null
     or char_length(p_prompt) < 1
     or char_length(p_prompt) > 12000
     or p_target_platform is null
     or char_length(p_target_platform) < 1
     or char_length(p_target_platform) > 80
     or p_aspect_ratio not in ('9:16','16:9','1:1','4:5')
     or p_duration_seconds not between 1 and 6
     or p_model_key is null
     or char_length(p_model_key) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'invalid_render_request';
  end if;

  -- Serialize all quota/idempotency decisions for this owner.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_owner_id::text, 0)
  );

  select * into v_existing
  from public.nexora_ai_video_render_jobs
  where owner_id = p_owner_id and idempotency_key = p_idempotency_key
  limit 1;
  if found then
    return pg_catalog.jsonb_build_object('job', pg_catalog.to_jsonb(v_existing), 'reused', true);
  end if;

  select count(*) into v_recent_count
  from public.nexora_ai_video_render_jobs
  where owner_id = p_owner_id
    and created_at >= now() - interval '24 hours'
    and status <> 'cancelled';

  if v_recent_count >= 3 then
    raise exception using errcode = 'P0001', message = 'video_daily_quota_exceeded';
  end if;

  select count(*) into v_active_count
  from public.nexora_ai_video_render_jobs
  where owner_id = p_owner_id
    and status in ('queued','validating','preparing','generating','encoding','quality_check');

  if v_active_count >= 1 then
    raise exception using errcode = 'P0001', message = 'video_active_job_limit';
  end if;

  insert into public.nexora_ai_video_render_jobs (
    owner_id, project_id, idempotency_key, prompt, input_media_paths,
    target_platform, aspect_ratio, requested_duration_seconds, model_key,
    request_metadata
  ) values (
    p_owner_id, p_project_id, p_idempotency_key, p_prompt, '{}'::text[],
    p_target_platform, p_aspect_ratio, p_duration_seconds, p_model_key,
    pg_catalog.jsonb_build_object('prompt_language','en','seed',42)
  )
  returning * into v_job;

  return pg_catalog.jsonb_build_object('job', pg_catalog.to_jsonb(v_job), 'reused', false);
end;
$$;

revoke all on function public.nexora_create_ai_video_render_job(uuid,uuid,text,text,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.nexora_create_ai_video_render_job(uuid,uuid,text,text,text,text,integer,text) to service_role;
