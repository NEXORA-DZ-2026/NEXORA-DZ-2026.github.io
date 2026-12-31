-- NEXORA AI foundation: private model registry and generation job ledger.
-- No model endpoint is enabled by this migration. All runtime operations are server-side.

create table if not exists public.nexora_ai_model_registry (
  id uuid primary key default gen_random_uuid(),
  model_key text not null,
  model_version text not null,
  capabilities text[] not null default '{}',
  source_kind text not null check (source_kind in ('nexora_trained', 'nexora_adapted', 'open_weight_hosted', 'external_approved')),
  license_reference text,
  artifact_sha256 text,
  runtime_adapter_version text,
  hardware_profile jsonb not null default '{}'::jsonb,
  limits jsonb not null default '{}'::jsonb,
  evaluation_report jsonb not null default '{}'::jsonb,
  deployment_state text not null default 'disabled'
    check (deployment_state in ('disabled', 'staging', 'enabled')),
  external_network_approved boolean not null default false,
  approval_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (model_key, model_version),
  check (model_key ~ '^[a-z0-9][a-z0-9._-]{1,100}$'),
  check (model_version <> '')
);

create index if not exists nexora_ai_model_registry_state_idx
  on public.nexora_ai_model_registry (deployment_state, model_key);

create table if not exists public.nexora_ai_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  capability text not null check (capability in (
    'chat.generate', 'image.generate', 'image.edit',
    'video.generate', 'voice.synthesize', 'voice.transcribe'
  )),
  model_key text,
  model_version text,
  status text not null default 'queued' check (status in (
    'queued', 'validating', 'running', 'succeeded',
    'failed', 'cancel_requested', 'cancelled'
  )),
  client_request_id text,
  request_fingerprint text,
  input_metadata jsonb not null default '{}'::jsonb,
  output_object_path text,
  error_code text,
  usage_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, client_request_id),
  check (client_request_id is null or length(client_request_id) between 8 and 128),
  check (request_fingerprint is null or request_fingerprint ~ '^[a-f0-9]{64}$')
);

create index if not exists nexora_ai_generation_jobs_user_created_idx
  on public.nexora_ai_generation_jobs (user_id, created_at desc);
create index if not exists nexora_ai_generation_jobs_status_created_idx
  on public.nexora_ai_generation_jobs (status, created_at)
  where status in ('queued', 'validating', 'running', 'cancel_requested');

alter table public.nexora_ai_model_registry enable row level security;
alter table public.nexora_ai_generation_jobs enable row level security;

-- Users may inspect only their own job status. No client-side inserts or updates:
-- the trusted server gateway will create and advance jobs using service credentials.
drop policy if exists "Users can read own NEXORA AI jobs" on public.nexora_ai_generation_jobs;
create policy "Users can read own NEXORA AI jobs"
  on public.nexora_ai_generation_jobs
  for select
  to authenticated
  using (auth.uid() = user_id);

-- No policies are created for the model registry. It is server-managed only.
revoke all on public.nexora_ai_model_registry from anon, authenticated;
revoke insert, update, delete on public.nexora_ai_generation_jobs from anon, authenticated;
grant select on public.nexora_ai_generation_jobs to authenticated;

comment on table public.nexora_ai_model_registry is
  'Server-managed registry of NEXORA AI models. Runtime credentials and private endpoints must never be stored here.';
comment on table public.nexora_ai_generation_jobs is
  'Private generation job ledger. Client users can read only their own jobs; trusted server code manages lifecycle.';
