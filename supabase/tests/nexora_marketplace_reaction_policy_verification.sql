-- Read-only structural verification for marketplace reaction visibility.
DO $$
DECLARE
  v_select_policy text;
  v_insert_policy text;
  v_delete_policy text;
BEGIN
  SELECT qual INTO v_select_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'nexora_marketplace_product_reactions'
    AND policyname = 'Marketplace reactions visible for permitted products'
    AND cmd = 'SELECT';

  IF v_select_policy IS NULL
     OR v_select_policy = 'true'
     OR v_select_policy NOT ILIKE '%nexora_marketplace_products%'
     OR v_select_policy NOT ILIKE '%nexora_delivery_merchants%'
     OR v_select_policy NOT ILIKE '%is_available%'
     OR v_select_policy NOT ILIKE '%nexora_is_delivery_owner%' THEN
    RAISE EXCEPTION 'FAIL: marketplace reaction SELECT policy is missing or too broad';
  END IF;

  SELECT with_check INTO v_insert_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'nexora_marketplace_product_reactions'
    AND policyname = 'Marketplace users react as themselves'
    AND cmd = 'INSERT';

  IF v_insert_policy IS NULL
     OR position('auth.uid()' in v_insert_policy) = 0
     OR position('user_id' in v_insert_policy) = 0
     OR v_insert_policy NOT ILIKE '%is_available%' THEN
    RAISE EXCEPTION 'FAIL: marketplace reaction INSERT policy is not owner-scoped';
  END IF;

  SELECT qual INTO v_delete_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'nexora_marketplace_product_reactions'
    AND policyname = 'Marketplace users remove own reactions'
    AND cmd = 'DELETE';

  IF v_delete_policy IS NULL
     OR position('auth.uid()' in v_delete_policy) = 0
     OR position('user_id' in v_delete_policy) = 0 THEN
    RAISE EXCEPTION 'FAIL: marketplace reaction DELETE policy is not owner-scoped';
  END IF;

  RAISE NOTICE 'PASS: reaction reads are product-scoped; insert/delete remain owner-scoped.';
END
$$;
