-- Persist profile field-visibility preferences on the profile row.
-- This keeps the public-profile renderer able to read only the owner's explicitly
-- approved display flags while existing account_visibility RLS still gates the row.
alter table public.profiles
  add column if not exists profile_visibility jsonb not null
  default '{"country":false,"work_type":false,"gender":false,"birth_date":false,"marital_status":false}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid='public.profiles'::regclass
      and conname='profiles_profile_visibility_shape_check'
  ) then
    alter table public.profiles
      add constraint profiles_profile_visibility_shape_check
      check (
        jsonb_typeof(profile_visibility)='object'
        and jsonb_typeof(profile_visibility->'country')='boolean'
        and jsonb_typeof(profile_visibility->'work_type')='boolean'
        and jsonb_typeof(profile_visibility->'gender')='boolean'
        and jsonb_typeof(profile_visibility->'birth_date')='boolean'
        and jsonb_typeof(profile_visibility->'marital_status')='boolean'
      );
  end if;
end
$$;

-- Preserve existing user choices where they were previously stored in auth metadata.
update public.profiles p
set profile_visibility=jsonb_build_object(
  'country',case when jsonb_typeof(u.raw_user_meta_data->'profile_visibility'->'country')='boolean' then (u.raw_user_meta_data->'profile_visibility'->>'country')::boolean else false end,
  'work_type',case when jsonb_typeof(u.raw_user_meta_data->'profile_visibility'->'work_type')='boolean' then (u.raw_user_meta_data->'profile_visibility'->>'work_type')::boolean else false end,
  'gender',case when jsonb_typeof(u.raw_user_meta_data->'profile_visibility'->'gender')='boolean' then (u.raw_user_meta_data->'profile_visibility'->>'gender')::boolean else false end,
  'birth_date',case when jsonb_typeof(u.raw_user_meta_data->'profile_visibility'->'birth_date')='boolean' then (u.raw_user_meta_data->'profile_visibility'->>'birth_date')::boolean else false end,
  'marital_status',case when jsonb_typeof(u.raw_user_meta_data->'profile_visibility'->'marital_status')='boolean' then (u.raw_user_meta_data->'profile_visibility'->>'marital_status')::boolean else false end
)
from auth.users u
where u.id=p.id
  and jsonb_typeof(u.raw_user_meta_data->'profile_visibility')='object';
