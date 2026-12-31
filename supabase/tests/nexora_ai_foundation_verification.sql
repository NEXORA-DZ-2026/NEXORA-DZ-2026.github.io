-- NEXORA AI foundation verification (read-only).
-- Run after migration 202612310001_nexora_ai_foundation.
-- Expected: both tables exist with RLS enabled; registry has no client policies;
-- jobs has exactly one authenticated SELECT policy scoped to auth.uid().

select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  (select count(*) from pg_policies p
   where p.schemaname = 'public' and p.tablename = c.relname) as policy_count
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('nexora_ai_model_registry', 'nexora_ai_generation_jobs')
order by c.relname;

select policyname, cmd, roles, qual
from pg_policies
where schemaname = 'public'
  and tablename = 'nexora_ai_generation_jobs';

-- Confirm no model is accidentally enabled before a private runtime exists.
select model_key, model_version, deployment_state
from public.nexora_ai_model_registry
order by model_key, model_version;
