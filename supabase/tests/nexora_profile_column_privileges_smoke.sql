-- Rollback-only verification of column-level profile read restrictions.
-- The migration is deployment-gated; this test does not persist its grants.
begin;

revoke select on table public.profiles from authenticated;
grant select (
  id, display_name, username, avatar_url, cover_url, bio, created_at,
  hide_friends, hide_followers, chat_avatar_shape, account_visibility,
  friend_requests_enabled, message_privacy, account_mode, profile_visibility
) on table public.profiles to authenticated;

do $$
begin
  if has_column_privilege('authenticated','public.profiles','country','SELECT')
     or has_column_privilege('authenticated','public.profiles','profile_work_type','SELECT')
     or has_column_privilege('authenticated','public.profiles','profile_gender','SELECT')
     or has_column_privilege('authenticated','public.profiles','profile_birth_date','SELECT')
     or has_column_privilege('authenticated','public.profiles','profile_marital_status','SELECT') then
    raise exception 'Authenticated role still has direct SELECT on a private profile field.';
  end if;
  if not has_column_privilege('authenticated','public.profiles','id','SELECT')
     or not has_column_privilege('authenticated','public.profiles','profile_visibility','SELECT')
     or not has_column_privilege('authenticated','public.profiles','cover_url','SELECT')
     or not has_column_privilege('authenticated','public.profiles','display_name','SELECT') then
    raise exception 'A required safe profile column lost SELECT permission.';
  end if;
end
$$;

select
  has_column_privilege('authenticated','public.profiles','country','SELECT') as can_select_country,
  has_column_privilege('authenticated','public.profiles','profile_birth_date','SELECT') as can_select_birth_date,
  has_column_privilege('authenticated','public.profiles','id','SELECT') as can_select_id,
  has_column_privilege('authenticated','public.profiles','profile_visibility','SELECT') as can_select_visibility,
  has_column_privilege('authenticated','public.profiles','cover_url','SELECT') as can_select_cover_url;

rollback;
