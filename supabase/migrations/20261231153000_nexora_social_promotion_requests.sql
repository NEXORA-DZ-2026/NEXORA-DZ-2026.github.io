-- NEXORA: public requests for promotion of external social pages/accounts.
-- Safe to re-run; the live schema was applied before adding this migration file.
create table if not exists public.nexora_social_promotion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('page','account')),
  platform text[] not null check (cardinality(platform)>0 and platform <@ array['facebook','tiktok','instagram','youtube']::text[]),
  target_url text not null check (target_url ~* '^https?://'),
  display_name text not null check (char_length(display_name) between 2 and 120),
  campaign_goal text not null check (campaign_goal in ('followers','views','engagement','sales','awareness','leads')),
  target_countries text[] not null default '{}',
  target_languages text[] not null default '{}',
  audience_description text,
  duration_days integer not null check (duration_days between 3 and 90),
  client_ad_budget numeric(12,2) not null default 0 check (client_ad_budget>=0),
  budget_currency text not null default 'DZD' check (budget_currency in ('DZD','EUR','USD','GBP')),
  service_fee_quote numeric(12,2) check (service_fee_quote is null or service_fee_quote>=0),
  ad_budget_quote numeric(12,2) check (ad_budget_quote is null or ad_budget_quote>=0),
  client_contact text,
  request_notes text,
  status text not null default 'pending_review' check (status in ('pending_review','quoted','approved','paid','in_progress','completed','rejected','cancelled')),
  owner_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nexora_social_promotion_requests enable row level security;
revoke all on public.nexora_social_promotion_requests from anon;
grant select,insert,update on public.nexora_social_promotion_requests to authenticated;

drop policy if exists nx_social_promo_insert_verified on public.nexora_social_promotion_requests;
create policy nx_social_promo_insert_verified
on public.nexora_social_promotion_requests
for insert to authenticated
with check (
  user_id=auth.uid()
  and (
    coalesce(((auth.jwt()->'app_metadata')->>'nexora_verified')::boolean,false)
    or auth.uid()='3ec455f7-810c-42db-a51c-534393ba2856'::uuid
  )
);

drop policy if exists nx_social_promo_select_owner_or_self on public.nexora_social_promotion_requests;
create policy nx_social_promo_select_owner_or_self
on public.nexora_social_promotion_requests
for select to authenticated
using (user_id=auth.uid() or auth.uid()='3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

drop policy if exists nx_social_promo_owner_update on public.nexora_social_promotion_requests;
create policy nx_social_promo_owner_update
on public.nexora_social_promotion_requests
for update to authenticated
using (auth.uid()='3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
with check (auth.uid()='3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

create index if not exists nx_social_promo_user_created_idx
on public.nexora_social_promotion_requests(user_id,created_at desc);
create index if not exists nx_social_promo_status_created_idx
on public.nexora_social_promotion_requests(status,created_at desc);
