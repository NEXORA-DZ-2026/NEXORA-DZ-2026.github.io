-- NEXORA AI video worker leases and atomic queue claiming.

alter table public.nexora_ai_video_render_jobs
  add column worker_id text null check (worker_id is null or char_length(worker_id) between 3 and 128),
  add column heartbeat_at timestamptz null,
  add column lease_expires_at timestamptz null;

create index nexora_ai_video_render_jobs_lease_idx
  on public.nexora_ai_video_render_jobs (lease_expires_at)
  where status in ('validating','preparing','generating','encoding','quality_check');

create or replace function public.nexora_claim_ai_video_render_job(p_worker_id text)
returns setof public.nexora_ai_video_render_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid;
begin
  if p_worker_id is null or char_length(p_worker_id) < 3 or char_length(p_worker_id) > 128 then
    raise exception 'Invalid worker identifier';
  end if;

  update public.nexora_ai_video_render_jobs
  set status = 'failed',
      error_code = 'worker_lease_expired',
      error_message = 'The render worker lease expired before the job completed',
      finished_at = now(),
      worker_id = null,
      heartbeat_at = null,
      lease_expires_at = null
  where status in ('validating','preparing','generating','encoding','quality_check')
    and lease_expires_at is not null
    and lease_expires_at < now();

  update public.nexora_ai_video_render_jobs
  set status = 'queued',
      progress = 0,
      error_code = null,
      error_message = null,
      finished_at = null,
      started_at = null,
      worker_id = null,
      heartbeat_at = null,
      lease_expires_at = null
  where status = 'failed'
    and error_code = 'worker_lease_expired'
    and attempts < max_attempts;

  select j.id into v_job_id
  from public.nexora_ai_video_render_jobs j
  where j.status = 'queued' and j.cancel_requested = false
  order by j.created_at asc
  for update skip locked
  limit 1;

  if v_job_id is null then
    return;
  end if;

  return query
  update public.nexora_ai_video_render_jobs j
  set status = 'validating',
      progress = 1,
      attempts = j.attempts + 1,
      worker_id = p_worker_id,
      heartbeat_at = now(),
      lease_expires_at = now() + interval '5 minutes',
      error_code = null,
      error_message = null,
      finished_at = null
  where j.id = v_job_id
  returning j.*;
end;
$$;

revoke all on function public.nexora_claim_ai_video_render_job(text) from public, anon, authenticated;
grant execute on function public.nexora_claim_ai_video_render_job(text) to service_role;
