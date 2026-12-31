-- Restrict the owner-profile identity predicate to direct-conversation participants.
-- This prevents authenticated users from probing arbitrary profile UUIDs.
CREATE OR REPLACE FUNCTION public.nexora_is_delivery_owner_profile(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.nexora_delivery_owner o
      WHERE o.singleton_id = true
        AND o.owner_user_id = p_user_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.conversation_members mine
      JOIN public.conversation_members target
        ON target.conversation_id = mine.conversation_id
      JOIN public.conversations c
        ON c.id = mine.conversation_id
      WHERE mine.user_id = auth.uid()
        AND target.user_id = p_user_id
        AND c.is_group = false
    );
$function$;
