-- Rollback-only behavioral verification for visibility-aware profile details.
begin;

create temp table nx_profile_details_test_ids(viewer uuid,target uuid);
insert into nx_profile_details_test_ids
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
  if not exists(select 1 from nx_profile_details_test_ids) then
    raise exception 'No eligible non-friend account pair for profile details RPC test.';
  end if;
end
$$;

create temp table nx_profile_details_test_results(test_case text, result jsonb);
grant select on nx_profile_details_test_ids to authenticated;
grant insert on nx_profile_details_test_results to authenticated;

update public.profiles
set account_visibility='public',
    country='NX_TEST_COUNTRY',
    profile_work_type='NX_TEST_WORK',
    profile_gender='NX_TEST_GENDER',
    profile_birth_date='1990-01-01',
    profile_marital_status='NX_TEST_STATUS',
    profile_visibility='{"country":false,"work_type":false,"gender":false,"birth_date":false,"marital_status":false}'::jsonb
where id=(select target from nx_profile_details_test_ids);

-- A non-owner must receive no hidden values.
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_details_test_ids),true);
set local role authenticated;
insert into nx_profile_details_test_results
select 'hidden_for_non_owner',public.nexora_profile_details((select target from nx_profile_details_test_ids));
reset role;

-- The owner can always read their own details.
select set_config('request.jwt.claim.sub',(select target::text from nx_profile_details_test_ids),true);
set local role authenticated;
insert into nx_profile_details_test_results
select 'owner_can_read_all',public.nexora_profile_details((select target from nx_profile_details_test_ids));
reset role;

-- Explicitly enabled fields become visible to a non-friend on a public profile.
update public.profiles
set profile_visibility='{"country":true,"work_type":true,"gender":true,"birth_date":true,"marital_status":true}'::jsonb
where id=(select target from nx_profile_details_test_ids);
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_details_test_ids),true);
set local role authenticated;
insert into nx_profile_details_test_results
select 'enabled_for_non_owner',public.nexora_profile_details((select target from nx_profile_details_test_ids));
reset role;

-- Private account details must not be returned to another member.
update public.profiles set account_visibility='private'
where id=(select target from nx_profile_details_test_ids);
select set_config('request.jwt.claim.sub',(select viewer::text from nx_profile_details_test_ids),true);
set local role authenticated;
insert into nx_profile_details_test_results
select 'private_account_denied',public.nexora_profile_details((select target from nx_profile_details_test_ids));
reset role;

do $$
declare
  hidden jsonb;
  owner_data jsonb;
  enabled jsonb;
  denied jsonb;
begin
  select result into hidden from nx_profile_details_test_results where test_case='hidden_for_non_owner';
  select result into owner_data from nx_profile_details_test_results where test_case='owner_can_read_all';
  select result into enabled from nx_profile_details_test_results where test_case='enabled_for_non_owner';
  select result into denied from nx_profile_details_test_results where test_case='private_account_denied';

  if hidden->>'country' is not null or hidden->>'profile_work_type' is not null
     or hidden->>'profile_gender' is not null or hidden->>'profile_birth_date' is not null
     or hidden->>'profile_marital_status' is not null then
    raise exception 'Hidden profile fields leaked to a non-owner: %', hidden;
  end if;
  if owner_data->>'country'<>'NX_TEST_COUNTRY' or owner_data->>'profile_work_type'<>'NX_TEST_WORK'
     or owner_data->>'profile_gender'<>'NX_TEST_GENDER' or owner_data->>'profile_birth_date'<>'1990-01-01'
     or owner_data->>'profile_marital_status'<>'NX_TEST_STATUS' then
    raise exception 'Profile owner could not read all fields: %', owner_data;
  end if;
  if enabled->>'country'<>'NX_TEST_COUNTRY' or enabled->>'profile_work_type'<>'NX_TEST_WORK'
     or enabled->>'profile_gender'<>'NX_TEST_GENDER' or enabled->>'profile_birth_date'<>'1990-01-01'
     or enabled->>'profile_marital_status'<>'NX_TEST_STATUS' then
    raise exception 'Explicitly enabled profile fields were not returned: %', enabled;
  end if;
  if denied is not null then
    raise exception 'Private account details were returned to another member: %', denied;
  end if;
end
$$;

select test_case,result from nx_profile_details_test_results order by test_case;
rollback;
