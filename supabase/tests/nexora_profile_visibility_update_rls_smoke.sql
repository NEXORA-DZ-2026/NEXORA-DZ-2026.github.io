-- Rollback-only test for owner-only profile visibility writes under the proposed column lock.
begin;

create temp table nx_profile_visibility_write_ids(viewer uuid,target uuid);
insert into nx_profile_visibility_write_ids
select a.id,b.id
from public.profiles a cross join public.profiles b
where a.id<>b.id
  and not public.nexora_are_friends(a.id,b.id)
  and not public.nexora_is_delivery_owner_profile(b.id)
order by a.id,b.id limit 1;

do $$
begin
  if not exists(select 1 from nx_profile_visibility_write_ids) then
    raise exception 'No eligible account pair for profile visibility write test.';
  end if;
end
$$;

create temp table nx_profile_visibility_write_results(test_case text, affected_rows int);
grant select on nx_profile_visibility_write_ids to authenticated;
grant insert on nx_profile_visibility_write_results to authenticated;

-- Simulate the grants from the deployment-gated sensitive-column lock migration.
revoke select on table public.profiles from authenticated;
grant select (
  id, display_name, username, avatar_url, bio, created_at,
  hide_friends, hide_followers, chat_avatar_shape, account_visibility,
  friend_requests_enabled, message_privacy, account_mode, profile_visibility
) on table public.profiles to authenticated;

-- Non-owner attempts to change another account's settings: RLS must affect zero rows.
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_visibility_write_ids),true);
set local role authenticated;
with changed as (
  update public.profiles
  set profile_visibility='{"country":true,"work_type":false,"gender":false,"birth_date":false,"marital_status":false}'::jsonb
  where id=(select target from nx_profile_visibility_write_ids)
  returning id
)
insert into nx_profile_visibility_write_results
select 'non_owner_update_denied',(select count(*)::int from changed);
reset role;

-- Owner updates their own settings successfully without SELECT on sensitive columns.
select set_config('request.jwt.claim.sub',(select target::text from nx_profile_visibility_write_ids),true);
set local role authenticated;
with changed as (
  update public.profiles
  set profile_visibility='{"country":true,"work_type":true,"gender":true,"birth_date":true,"marital_status":true}'::jsonb
  where id=auth.uid()
  returning id
)
insert into nx_profile_visibility_write_results
select 'owner_update_allowed',(select count(*)::int from changed);
reset role;

do $$
begin
  if (select affected_rows from nx_profile_visibility_write_results where test_case='non_owner_update_denied')<>0 then
    raise exception 'A non-owner updated another account profile visibility.';
  end if;
  if (select affected_rows from nx_profile_visibility_write_results where test_case='owner_update_allowed')<>1 then
    raise exception 'The owner could not update their own profile visibility.';
  end if;
end
$$;

select * from nx_profile_visibility_write_results order by test_case;
rollback;
