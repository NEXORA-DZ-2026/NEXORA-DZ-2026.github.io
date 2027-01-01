CREATE OR REPLACE FUNCTION public.nexora_courier_decline_assignment(p_assignment_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_courier_id uuid;
  v_next_courier_id uuid;
  v_next_user_id uuid;
  v_order_id uuid;
  v_order_status text;
  v_assignment_status text;
  v_owner_id uuid;
  v_code text;
  v_target_lat double precision;
  v_target_lon double precision;
begin
  IF auth.uid() IS NOT NULL
     AND auth.uid() <> '3ec455f7-810c-42db-a51c-534393ba2856'::uuid
     AND COALESCE((auth.jwt() -> 'app_metadata' ->> 'nexora_verified')::boolean, true) = false THEN
    RAISE EXCEPTION 'Account verification required' USING ERRCODE = '42501';
  END IF;

  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول';
  end if;

  select c.id into v_courier_id
  from public.nexora_delivery_couriers c
  where c.user_id = auth.uid() and c.status = 'active';

  if v_courier_id is null then
    raise exception 'حساب المندوب غير نشط أو غير موجود';
  end if;

  select a.order_id, a.status, o.status
    into v_order_id, v_assignment_status, v_order_status
  from public.nexora_delivery_assignments a
  join public.nexora_delivery_orders o on o.id = a.order_id
  where a.id = p_assignment_id
    and a.courier_id = v_courier_id
  for update of a, o;

  if v_order_id is null then
    raise exception 'هذا الطلب غير مسند إلى حسابك';
  end if;

  if v_assignment_status <> 'assigned' or v_order_status <> 'assigned' then
    raise exception 'يمكن رفض الإسناد قبل تأكيد استلامه فقط';
  end if;

  select
    coalesce(d.customer_latitude, d.purchase_place_latitude, d.recipient_latitude)::double precision,
    coalesce(d.customer_longitude, d.purchase_place_longitude, d.recipient_longitude)::double precision
  into v_target_lat, v_target_lon
  from public.nexora_delivery_order_details d
  where d.order_id = v_order_id;

  select c.id, c.user_id
    into v_next_courier_id, v_next_user_id
  from public.nexora_delivery_couriers c
  join public.nexora_delivery_courier_locations l
    on l.courier_id = c.id
   and l.recorded_at >= now() - interval '3 minutes'
  where c.status = 'active'
    and c.is_online = true
    and c.last_seen_at >= now() - interval '3 minutes'
    and c.id <> v_courier_id
    and not exists (
      select 1
      from public.nexora_delivery_events e
      where e.order_id = v_order_id
        and e.courier_id = c.id
        and e.event_type in ('courier_declined', 'courier_auto_declined')
    )
    and not exists (
      select 1
      from public.nexora_delivery_assignments a2
      where a2.courier_id = c.id
        and a2.order_id <> v_order_id
        and a2.status in ('assigned','accepted','picked_up','purchased','in_transit','delivery_reported','return_requested','return_in_progress','disputed')
    )
  order by
    case
      when v_target_lat is not null and v_target_lon is not null then
        power(l.latitude - v_target_lat, 2)
        + power((l.longitude - v_target_lon) * cos(radians(v_target_lat)), 2)
      else 0
    end asc,
    l.recorded_at desc
  limit 1
  for update of c skip locked;

  update public.nexora_delivery_events
  set details = 'رفض المندوب الإسناد؛ يجري البحث تلقائياً عن مندوب بديل.'
  where order_id = v_order_id
    and courier_id = v_courier_id
    and event_type = 'courier_declined'
    and created_at > now() - interval '10 seconds';

  insert into public.nexora_delivery_events(order_id, courier_id, event_type, details)
  values (
    v_order_id,
    v_courier_id,
    'courier_declined',
    'رفض المندوب الإسناد؛ تم استبعاده من هذا الطلب.'
  );

  select owner_user_id into v_owner_id
  from public.nexora_delivery_owner
  where singleton_id = true;

  select coalesce(tracking_code, 'ORD-' || upper(substr(replace(id::text, '-', ''), 1, 8)))
    into v_code
  from public.nexora_delivery_orders
  where id = v_order_id;

  if v_next_courier_id is not null then
    update public.nexora_delivery_assignments
       set courier_id = v_next_courier_id,
           status = 'assigned',
           assigned_at = now(),
           updated_at = now()
     where id = p_assignment_id;

    update public.nexora_delivery_orders
       set status = 'assigned', updated_at = now()
     where id = v_order_id;

    insert into public.nexora_delivery_events(order_id, courier_id, event_type, details)
    values (v_order_id, v_next_courier_id, 'courier_auto_reassigned',
      'تم تحويل الطلب تلقائياً إلى مندوب متاح أقرب إلى موقع الاستلام.');

    insert into public.notifications(user_id, actor_id, type, content, is_read, created_at)
    values (v_next_user_id, auth.uid(), 'delivery_new_assignment',
      'أُسند إليك تلقائياً طلب توصيل بديل رقم ' || v_code || '. افتح NEXORA Delivery لقبوله أو رفضه.',
      false, now());

    if v_owner_id is not null then
      insert into public.notifications(user_id, actor_id, type, content, is_read, created_at)
      values (v_owner_id, auth.uid(), 'delivery_auto_reassigned',
        'تم تحويل الطلب رقم ' || v_code || ' تلقائياً إلى مندوب آخر بعد رفض الإسناد.',
        false, now());
    end if;

    perform public.nexora_notify_courier_payment_code(v_order_id);
    return true;
  end if;

  update public.nexora_delivery_assignments
     set status = 'cancelled', updated_at = now()
   where id = p_assignment_id;

  update public.nexora_delivery_orders
     set status = 'accepted', updated_at = now()
   where id = v_order_id;

  insert into public.nexora_delivery_events(order_id, courier_id, event_type, details)
  values (v_order_id, v_courier_id, 'courier_auto_assignment_unavailable',
    'لم يوجد مندوب متصل ومتاح حالياً؛ أعيد الطلب إلى قائمة الإدارة لإعادة الإسناد.');

  if v_owner_id is not null then
    insert into public.notifications(user_id, actor_id, type, content, is_read, created_at)
    values (v_owner_id, auth.uid(), 'delivery_courier_declined',
      'رفض المندوب الطلب رقم ' || v_code || '، ولم يتوفر مندوب بديل متصل؛ عاد الطلب إلى لوحة الإدارة.',
      false, now());
  end if;

  return true;
end;
$function$
