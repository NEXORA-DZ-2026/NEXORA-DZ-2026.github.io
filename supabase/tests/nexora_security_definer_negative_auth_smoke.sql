-- NEXORA SECURITY DEFINER negative authorization smoke test.
-- Run in a disposable transaction-capable SQL session with permission to SET request.jwt.claims.
-- Uses a synthetic non-owner identity and calls only privileged RPCs expected to reject it.
-- No production rows should be changed: every call must reject before mutation.
-- This is a database-function claim-context test, NOT a substitute for PostgREST two-account API tests.

do $test$
declare
  v_count integer := 0;
begin
  perform set_config(
    'request.jwt.claim.sub',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    true
  );
  perform set_config(
    'request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","app_metadata":{"nexora_verified":true}}',
    true
  );

  begin
    perform public.nexora_update_geo_access_settings(false,false);
    raise exception 'TEST_FAIL: non-owner changed geo settings';
  exception when others then
    if sqlerrm like 'TEST_FAIL:%' then raise; end if;
    if sqlstate not in ('42501','P0001') then raise; end if;
    v_count := v_count + 1;
  end;

  begin
    perform public.nexora_assign_delivery_courier(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid
    );
    raise exception 'TEST_FAIL: non-owner assigned courier';
  exception when others then
    if sqlerrm like 'TEST_FAIL:%' then raise; end if;
    if sqlstate not in ('42501','P0001') then raise; end if;
    v_count := v_count + 1;
  end;

  begin
    perform public.nexora_approve_courier_application(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid
    );
    raise exception 'TEST_FAIL: non-owner approved courier';
  exception when others then
    if sqlerrm like 'TEST_FAIL:%' then raise; end if;
    if sqlstate not in ('42501','P0001') then raise; end if;
    v_count := v_count + 1;
  end;

  begin
    perform public.nexora_staff_set_courier_active(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
      false
    );
    raise exception 'TEST_FAIL: unauthorized user changed courier status';
  exception when others then
    if sqlerrm like 'TEST_FAIL:%' then raise; end if;
    if sqlstate not in ('42501','P0001') then raise; end if;
    v_count := v_count + 1;
  end;

  begin
    perform public.nexora_verify_baridimob_payment(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
      false
    );
    raise exception 'TEST_FAIL: unauthorized user verified payment';
  exception when others then
    if sqlerrm like 'TEST_FAIL:%' then raise; end if;
    if sqlstate not in ('42501','P0001') then raise; end if;
    v_count := v_count + 1;
  end;

  if v_count <> 5 then
    raise exception 'TEST_FAIL: expected 5 negative tests, got %', v_count;
  end if;
  raise notice 'PASS: % unauthorized owner/staff actions rejected', v_count;
end
$test$;
