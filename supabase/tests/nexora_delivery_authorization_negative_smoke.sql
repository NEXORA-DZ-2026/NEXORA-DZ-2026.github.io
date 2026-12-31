-- Negative authorization smoke test for delivery SECURITY DEFINER RPCs.
-- Uses an existing ordinary account and random nonexistent resource IDs.
-- No business rows are inserted or updated. Always rolls back.
-- This SQL claim-context test is not a substitute for two-session PostgREST tests.

BEGIN;
DO $test$
DECLARE
  v_user uuid;
  v_fake_order uuid := gen_random_uuid();
  v_fake_assignment uuid := gen_random_uuid();
  v_raised boolean;
BEGIN
  SELECT id INTO v_user FROM auth.users
  WHERE id <> '3ec455f7-810c-42db-a51c-534393ba2856'::uuid
  ORDER BY created_at LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'TEST_SETUP_FAIL: ordinary non-owner account unavailable';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_user::text,true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object(
      'sub',v_user::text,
      'role','authenticated',
      'app_metadata',jsonb_build_object('nexora_verified',true)
    )::text,true);

  -- Ordinary users must not view courier-wide history.
  v_raised:=false;
  BEGIN
    PERFORM * FROM public.nexora_delivery_courier_history(NULL);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: ordinary user accessed courier history'; END IF;

  -- A user cannot mutate an order they do not own.
  v_raised:=false;
  BEGIN
    PERFORM public.nexora_customer_cancel_delivery_order(v_fake_order);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: arbitrary order cancellation accepted'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_customer_request_delivery_return(v_fake_order);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: arbitrary return request accepted'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_customer_select_cash_payment(v_fake_order);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: arbitrary payment change accepted'; END IF;

  -- A non-courier cannot publish location, progress an assignment, or report delivery.
  v_raised:=false;
  BEGIN
    PERFORM public.nexora_courier_update_live_location(36.7,7.7,10);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-courier location update accepted'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_delivery_courier_update_status(v_fake_assignment,'delivered','test');
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-courier status transition accepted'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_courier_report_delivery(v_fake_order);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-courier delivery report accepted'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_courier_report_customer_refusal(v_fake_order);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-courier refusal report accepted'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM * FROM public.nexora_courier_get_assigned_order_details(ARRAY[v_fake_order]);
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-courier read assigned-order details'; END IF;

  v_raised:=false;
  BEGIN
    PERFORM public.nexora_courier_submit_purchase_items(
      v_fake_assignment,
      '[{"name":"test","quantity":1,"unit_price":1}]'::jsonb,
      NULL
    );
  EXCEPTION WHEN OTHERS THEN v_raised:=true;
  END;
  IF NOT v_raised THEN RAISE EXCEPTION 'FAIL: non-courier submitted purchase items'; END IF;

  RAISE NOTICE 'PASS: 10 ordinary-user negative authorization checks';
END
$test$;
ROLLBACK;
