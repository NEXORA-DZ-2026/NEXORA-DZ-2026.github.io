-- Deployment-gated privacy hardening for profile detail columns.
-- Apply only after the frontend uses nexora_profile_details() for own/member details.
revoke select on table public.profiles from authenticated;

grant select (
  id,
  display_name,
  username,
  avatar_url,
  cover_url,
  bio,
  created_at,
  hide_friends,
  hide_followers,
  chat_avatar_shape,
  account_visibility,
  friend_requests_enabled,
  message_privacy,
  account_mode,
  profile_visibility
) on table public.profiles to authenticated;
