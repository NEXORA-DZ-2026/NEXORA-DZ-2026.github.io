-- NEXORA AI video render-job control plane.
-- Depends on the deployed nexora_ai_video_projects foundation table.

create table public.nexora_ai_video_render_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid null references public.nexora_ai_video_projects(id) on delete set null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  prompt text not null check (char_length(prompt) between 1 and 12000),
  negative_prompt text null check (negative_prompt is null or char_length(negative_prompt) <= 4000),
  input_media_paths text[] not null default '{}'::text[],
  target_platform text not null default 'all' check (char_length(target_platform) between 1 and 80),
  aspect_ratio text not null default '9:16' check (aspect_ratio in ('9:16','16:9','1:1','4:5')),
  requested_duration_seconds integer not null default 60 check (requested_duration_seconds between 1 and 1800),
  model_key text not null default 'unassigned' check (char_length(model_key) between 1 and 100),
  status text not null default 'queued'
    check (status in ('queued','validating','preparing','generating','encoding','quality_check','completed','failed','cancelled')),
  progress smallint not null default 0 check (progress between 0 and 100),
  attempts smallint not null default 0 check (attempts between 0 and 5),
  max_attempts smallint not null default 2 check (max_attempts between 1 and 5),
  cancel_requested boolean not null default false,
  output_object_path text null,
  preview_object_path text null,
  error_code text null,
  error_message text null check (error_message is null or char_length(error_message) <= 2000),
  request_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(request_metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz null,
  finished_at timestamptz null,
  constraint nexora_ai_video_render_jobs_idempotency unique (owner_id, idempotency_key),
  constraint nexora_ai_video_render_jobs_output_owner_path
    check (output_object_path is null or split_part(output_object_path, '/', 1) = owner_id::text),
  constraint nexora_ai_video_render_jobs_preview_owner_path
    check (preview_object_path is null or split_part(preview_object_path, '/', 1) = owner_id::text)
);

create index nexora_ai_video_render_jobs_owner_created_idx
  on public.nexora_ai_video_render_jobs (owner_id, created_at desc);
create index nexora_ai_video_render_jobs_queue_idx
  on public.nexora_ai_video_render_jobs (created_at)
  where status = 'queued';
create index nexora_ai_video_render_jobs_active_idx
  on public.nexora_ai_video_render_jobs (updated_at)
  where status in ('validating','preparing','generating','encoding','quality_check');

create table public.nexora_ai_video_render_job_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.nexora_ai_video_render_jobs(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('queued','status','progress')),
  status text not null check (status in ('queued','validating','preparing','generating','encoding','quality_check','completed','failed','cancelled')),
  progress smallint not null check (progress between 0 and 100),
  message text null check (message is null or char_length(message) <= 500),
  created_at timestamptz not null default now()
);
create index nexora_ai_video_render_job_events_owner_created_idx
  on public.nexora_ai_video_render_job_events (owner_id, created_at desc);
create index nexora_ai_video_render_job_events_job_created_idx
  on public.nexora_ai_video_render_job_events (job_id, created_at);

create or replace function public.nexora_ai_video_render_job_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_owner uuid;
  v_path text;
begin
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id
       or new.idempotency_key is distinct from old.idempotency_key then
      raise exception 'Render job owner and idempotency key are immutable';
    end if;
  elsif new.status <> 'queued' or new.progress <> 0 or new.attempts <> 0 then
    raise exception 'New render jobs must begin queued at zero progress';
  end if;

  if new.project_id is not null then
    select p.owner_id into v_project_owner
    from public.nexora_ai_video_projects p
    where p.id = new.project_id;
    if v_project_owner is null or v_project_owner <> new.owner_id then
      raise exception 'Render job project does not belong to its owner';
    end if;
  end if;

  foreach v_path in array coalesce(new.input_media_paths, '{}'::text[]) loop
    if split_part(v_path, '/', 1) <> new.owner_id::text then
      raise exception 'Input media must be stored in the owner private folder';
    end if;
  end loop;

  if new.output_object_path is not null
     and split_part(new.output_object_path, '/', 1) <> new.owner_id::text then
    raise exception 'Output media must be stored in the owner private folder';
  end if;
  if new.preview_object_path is not null
     and split_part(new.preview_object_path, '/', 1) <> new.owner_id::text then
    raise exception 'Preview media must be stored in the owner private folder';
  end if;

  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      if not (
        (old.status = 'queued' and new.status in ('validating','cancelled','failed')) or
        (old.status = 'validating' and new.status in ('preparing','generating','cancelled','failed')) or
        (old.status = 'preparing' and new.status in ('generating','cancelled','failed')) or
        (old.status = 'generating' and new.status in ('encoding','cancelled','failed')) or
        (old.status = 'encoding' and new.status in ('quality_check','cancelled','failed')) or
        (old.status = 'quality_check' and new.status in ('completed','failed')) or
        (old.status = 'failed' and new.status = 'queued' and old.attempts < old.max_attempts)
      ) then
        raise exception 'Invalid render job status transition: % -> %', old.status, new.status;
      end if;
    end if;
    if new.progress < old.progress and not (old.status = 'failed' and new.status = 'queued') then
      raise exception 'Render job progress cannot move backwards';
    end if;
  end if;

  if new.status = 'completed' and (new.progress <> 100 or new.output_object_path is null) then
    raise exception 'Completed render jobs require 100 percent progress and an output file';
  end if;
  if new.status in ('completed','failed','cancelled') then
    new.finished_at = coalesce(new.finished_at, now());
  else
    new.finished_at = null;
  end if;
  if new.status <> 'queued' and new.started_at is null then
    new.started_at = now();
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger nexora_ai_video_render_job_validate_trigger
before insert or update on public.nexora_ai_video_render_jobs
for each row execute function public.nexora_ai_video_render_job_validate();

create or replace function public.nexora_ai_video_render_job_log_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.nexora_ai_video_render_job_events
      (job_id, owner_id, event_type, status, progress, message)
    values
      (new.id, new.owner_id, 'queued', new.status, new.progress, 'Render request queued');
  elsif new.status is distinct from old.status then
    insert into public.nexora_ai_video_render_job_events
      (job_id, owner_id, event_type, status, progress, message)
    values
      (new.id, new.owner_id, 'status', new.status, new.progress, null);
  elsif new.progress is distinct from old.progress then
    insert into public.nexora_ai_video_render_job_events
      (job_id, owner_id, event_type, status, progress, message)
    values
      (new.id, new.owner_id, 'progress', new.status, new.progress, null);
  end if;
  return new;
end;
$$;

create trigger nexora_ai_video_render_job_event_trigger
after insert or update on public.nexora_ai_video_render_jobs
for each row execute function public.nexora_ai_video_render_job_log_event();

alter table public.nexora_ai_video_render_jobs enable row level security;
alter table public.nexora_ai_video_render_job_events enable row level security;

create policy "Users read own NEXORA video render jobs"
on public.nexora_ai_video_render_jobs for select to authenticated
using (owner_id = (select auth.uid()));

create policy "Users read own NEXORA video render job events"
on public.nexora_ai_video_render_job_events for select to authenticated
using (owner_id = (select auth.uid()));

revoke all on table public.nexora_ai_video_render_jobs from anon, authenticated;
revoke all on table public.nexora_ai_video_render_job_events from anon, authenticated;
grant select on table public.nexora_ai_video_render_jobs to authenticated;
grant select on table public.nexora_ai_video_render_job_events to authenticated;
grant all on table public.nexora_ai_video_render_jobs to service_role;
grant all on table public.nexora_ai_video_render_job_events to service_role;

revoke all on function public.nexora_ai_video_render_job_validate() from public, anon, authenticated;
revoke all on function public.nexora_ai_video_render_job_log_event() from public, anon, authenticated;
grant execute on function public.nexora_ai_video_render_job_validate() to service_role;
grant execute on function public.nexora_ai_video_render_job_log_event() to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'nexora-ai-video','nexora-ai-video',false,262144000,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','audio/mpeg','audio/mp4','audio/wav','audio/ogg']::text[]
)
on conflict (id) do nothing;

create policy "NEXORA AI video owners read own assets"
on storage.objects for select to authenticated
using (bucket_id = 'nexora-ai-video' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "NEXORA AI video owners upload own assets"
on storage.objects for insert to authenticated
with check (bucket_id = 'nexora-ai-video' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "NEXORA AI video owners update own assets"
on storage.objects for update to authenticated
using (bucket_id = 'nexora-ai-video' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'nexora-ai-video' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "NEXORA AI video owners delete own assets"
on storage.objects for delete to authenticated
using (bucket_id = 'nexora-ai-video' and (storage.foldername(name))[1] = (select auth.uid())::text);
