-- The unique constraint already owns an equivalent index.
-- Keep follows_unique_pair and remove the redundant standalone index.
DROP INDEX IF EXISTS public.follows_follower_following_uidx;
