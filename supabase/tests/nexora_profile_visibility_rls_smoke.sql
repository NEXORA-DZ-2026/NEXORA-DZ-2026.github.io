-- NEXORA profile visibility RLS smoke test.
-- Safe for an existing project: all profile mutations occur inside this transaction and are rolled back.
begin;

create temp table nx_profile_test_ids(viewer uuid,target uuid);
insert into nx_profile_test_ids
select a.id,b.id
from public.profiles a
cross join public.profiles b
where a.id<>b.id
  and not public.nexora_are_friends(a.id,b.id)
  and not public.nexora_is_delivery_owner_profile(b.id)
order by a.id,b.id
limit 1;

do $$
begin
  if not exists(select 1 from nx_profile_test_ids) then
    raise exception 'No non-friend profile pair is available for the visibility smoke test.';
  end if;
end
$$;

create temp table nx_profile_test_results(test_case text, visible_target_rows int);
grant select on nx_profile_test_ids to authenticated;
grant insert on nx_profile_test_results to authenticated;

-- Private profile: hidden from another member, visible to its owner.
update public.profiles
set account_visibility='private'
where id=(select target from nx_profile_test_ids);
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_test_ids),true);
set local role authenticated;
insert into nx_profile_test_results
select 'private_hidden_from_nonfriend',count(*)::int
from public.profiles where id=(select target from nx_profile_test_ids);
select set_config('request.jwt.claim.sub',(select target::text from nx_profile_test_ids),true);
insert into nx_profile_test_results
select 'private_visible_to_owner',count(*)::int
from public.profiles where id=(select target from nx_profile_test_ids);
reset role;

-- Friends-only profile: hidden from a verified non-friend, visible to its owner.
update public.profiles
set account_visibility='friends'
where id=(select target from nx_profile_test_ids);
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_test_ids),true);
set local role authenticated;
insert into nx_profile_test_results
select 'friends_hidden_from_nonfriend',count(*)::int
from public.profiles where id=(select target from nx_profile_test_ids);
select set_config('request.jwt.claim.sub',(select target::text from nx_profile_test_ids),true);
insert into nx_profile_test_results
select 'friends_visible_to_owner',count(*)::int
from public.profiles where id=(select target from nx_profile_test_ids);
reset role;

-- Public profile: visible to a non-friend.
update public.profiles
set account_visibility='public'
where id=(select target from nx_profile_test_ids);
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_test_ids),true);
set local role authenticated;
insert into nx_profile_test_results
select 'public_visible_to_nonfriend',count(*)::int
from public.profiles where id=(select target from nx_profile_test_ids);
reset role;

do $$
begin
  if exists(
    select 1 from nx_profile_test_results
    where (test_case in ('private_hidden_from_nonfriend','friends_hidden_from_nonfriend') and visible_target_rows<>0)
       or (test_case in ('private_visible_to_owner','friends_visible_to_owner','public_visible_to_nonfriend') and visible_target_rows<>1)
  ) then
    raise exception 'Profile visibility RLS smoke test failed: %',
      (select json_agg(r) from nx_profile_test_results r);
  end if;
  if (select count(*) from nx_profile_test_results)<>5 then
    raise exception 'Profile visibility RLS smoke test did not execute all five cases.';
  end if;
end
$$;

reset role;
select * from nx_profile_test_results order by test_case;
rollback;
