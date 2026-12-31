-- Daily image-generation quota for NEXORA AI.
create table if not exists public.nexora_ai_image_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default (timezone('utc', now())::date),
  successful_count integer not null default 0 check (successful_count >= 0),
  pending_count integer not null default 0 check (pending_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);
alter table public.nexora_ai_image_usage enable row level security;
revoke all on public.nexora_ai_image_usage from anon, authenticated;
grant select, insert, update, delete on public.nexora_ai_image_usage to service_role;

create or replace function public.nexora_reserve_ai_image(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_day date := (timezone('utc', now())::date); v_row public.nexora_ai_image_usage%rowtype;
begin
 if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 if p_user_id = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid then return jsonb_build_object('allowed',true,'owner',true,'remaining',null); end if;
 insert into public.nexora_ai_image_usage(user_id,usage_date) values(p_user_id,v_day) on conflict(user_id,usage_date) do nothing;
 select * into v_row from public.nexora_ai_image_usage where user_id=p_user_id and usage_date=v_day for update;
 if v_row.successful_count+v_row.pending_count>=5 then return jsonb_build_object('allowed',false,'owner',false,'remaining',0); end if;
 update public.nexora_ai_image_usage set pending_count=pending_count+1,updated_at=now() where user_id=p_user_id and usage_date=v_day;
 return jsonb_build_object('allowed',true,'owner',false,'remaining',greatest(0,5-v_row.successful_count-v_row.pending_count-1));
end; $$;

create or replace function public.nexora_finish_ai_image(p_user_id uuid,p_success boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_day date := (timezone('utc', now())::date); v_row public.nexora_ai_image_usage%rowtype;
begin
 if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 if p_user_id='3ec455f7-810c-42db-a51c-534393ba2856'::uuid then return jsonb_build_object('owner',true,'remaining',null); end if;
 update public.nexora_ai_image_usage set pending_count=greatest(0,pending_count-1),successful_count=successful_count+case when p_success then 1 else 0 end,updated_at=now()
 where user_id=p_user_id and usage_date=v_day returning * into v_row;
 return jsonb_build_object('owner',false,'successful_count',coalesce(v_row.successful_count,0),'remaining',greatest(0,5-coalesce(v_row.successful_count,0)-coalesce(v_row.pending_count,0)));
end; $$;
revoke all on function public.nexora_reserve_ai_image(uuid) from public,anon,authenticated;
revoke all on function public.nexora_finish_ai_image(uuid,boolean) from public,anon,authenticated;
grant execute on function public.nexora_reserve_ai_image(uuid) to service_role;
grant execute on function public.nexora_finish_ai_image(uuid,boolean) to service_role;
