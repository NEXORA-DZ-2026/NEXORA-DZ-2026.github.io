-- NEXORA owner creator workspace: targeted RLS planning and FK index improvements.
ALTER POLICY "owner manages private social accounts"
ON public.nexora_owner_social_accounts
USING (((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
   AND (owner_id = (select auth.uid())))
WITH CHECK (((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
   AND (owner_id = (select auth.uid())));

ALTER POLICY "owner manages private published content"
ON public.nexora_owner_published_content
USING (((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
   AND (owner_id = (select auth.uid())))
WITH CHECK (((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
   AND (owner_id = (select auth.uid()))
   AND ((project_id IS NULL) OR EXISTS (
     SELECT 1 FROM public.nexora_owner_creative_projects p
     WHERE p.id = nexora_owner_published_content.project_id
       AND p.owner_id = (select auth.uid())
   ))
   AND ((social_account_id IS NULL) OR EXISTS (
     SELECT 1 FROM public.nexora_owner_social_accounts a
     WHERE a.id = nexora_owner_published_content.social_account_id
       AND a.owner_id = (select auth.uid())
   )));

ALTER POLICY "owner manages private content metrics"
ON public.nexora_owner_content_metrics
USING (((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
   AND (owner_id = (select auth.uid())))
WITH CHECK (((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
   AND (owner_id = (select auth.uid()))
   AND EXISTS (
     SELECT 1 FROM public.nexora_owner_published_content c
     WHERE c.id = nexora_owner_content_metrics.content_id
       AND c.owner_id = (select auth.uid())
   ));

ALTER POLICY nx_social_promo_insert_verified
ON public.nexora_social_promotion_requests
WITH CHECK (
  user_id = (select auth.uid())
  AND (
    coalesce((((select auth.jwt()) -> 'app_metadata' ->> 'nexora_verified')::boolean), false)
    OR (select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid
  )
);

ALTER POLICY nx_social_promo_owner_update
ON public.nexora_social_promotion_requests
USING ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid)
WITH CHECK ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

ALTER POLICY nx_social_promo_select_owner_or_self
ON public.nexora_social_promotion_requests
USING (
  user_id = (select auth.uid())
  OR (select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid
);

CREATE INDEX IF NOT EXISTS nexora_owner_content_metrics_content_id_fk_idx
  ON public.nexora_owner_content_metrics (content_id);
CREATE INDEX IF NOT EXISTS nexora_owner_creator_revenue_project_id_fk_idx
  ON public.nexora_owner_creator_revenue (project_id);
CREATE INDEX IF NOT EXISTS nexora_owner_published_content_project_id_fk_idx
  ON public.nexora_owner_published_content (project_id);
CREATE INDEX IF NOT EXISTS nexora_owner_published_content_social_account_id_fk_idx
  ON public.nexora_owner_published_content (social_account_id);
