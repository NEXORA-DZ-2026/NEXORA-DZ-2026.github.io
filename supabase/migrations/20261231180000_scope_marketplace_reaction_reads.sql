-- Restrict marketplace reaction reads to products the caller is allowed to see.
-- Existing INSERT/UPDATE/DELETE policies are left untouched.

DROP POLICY IF EXISTS "Marketplace reactions visible"
ON public.nexora_marketplace_product_reactions;

CREATE POLICY "Marketplace reactions visible for permitted products"
ON public.nexora_marketplace_product_reactions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.nexora_marketplace_products p
    JOIN public.nexora_delivery_merchants m ON m.id = p.merchant_id
    WHERE p.id = nexora_marketplace_product_reactions.product_id
      AND m.status = 'active'
      AND (
        p.is_available = true
        OR m.user_id = (SELECT auth.uid())
        OR public.nexora_is_delivery_owner()
      )
  )
);
