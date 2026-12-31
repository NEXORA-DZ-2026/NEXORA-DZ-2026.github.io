-- Return only profile details that the caller is authorized to see.
-- Column-level SELECT revocation is intentionally a later deployment-gated migration.
create or replace function public.nexora_profile_details(p_profile_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'country', case
      when p.id = auth.uid() or coalesce((p.profile_visibility->>'country')::boolean,false)
      then p.country else null end,
    'profile_work_type', case
      when p.id = auth.uid() or coalesce((p.profile_visibility->>'work_type')::boolean,false)
      then p.profile_work_type else null end,
    'profile_gender', case
      when p.id = auth.uid() or coalesce((p.profile_visibility->>'gender')::boolean,false)
      then p.profile_gender else null end,
    'profile_birth_date', case
      when p.id = auth.uid() or coalesce((p.profile_visibility->>'birth_date')::boolean,false)
      then p.profile_birth_date else null end,
    'profile_marital_status', case
      when p.id = auth.uid() or coalesce((p.profile_visibility->>'marital_status')::boolean,false)
      then p.profile_marital_status else null end
  )
  from public.profiles p
  where p.id = p_profile_id
    and auth.uid() is not null
    and public.nexora_can_view_profile(p.id);
$function$;

revoke all on function public.nexora_profile_details(uuid) from public, anon;
grant execute on function public.nexora_profile_details(uuid) to authenticated;
