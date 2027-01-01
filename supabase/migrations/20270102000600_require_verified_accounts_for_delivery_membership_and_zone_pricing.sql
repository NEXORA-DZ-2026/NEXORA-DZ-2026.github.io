CREATE OR REPLACE FUNCTION public.nexora_delivery_review_customer_membership(p_membership_id uuid, p_decision text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_row public.nexora_delivery_customer_memberships%rowtype; v_code text;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول' using errcode='42501';
  end if;
  if auth.uid() <> '3ec455f7-810c-42db-a51c-534393ba2856'::uuid
     and coalesce((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean,true)=false then
    raise exception 'Account verification required' using errcode='42501';
  end if;
  if not public.nexora_is_delivery_owner() then
    raise exception 'هذه العملية مخصصة لمالك NEXORA فقط' using errcode='42501';
  end if;
  if p_decision not in ('active','rejected','suspended') then raise exception 'قرار غير صالح'; end if;
  select * into v_row from public.nexora_delivery_customer_memberships where id=p_membership_id for update;
  if not found then raise exception 'طلب العضوية غير موجود'; end if;
  if v_row.status <> 'pending' and not (v_row.status='active' and p_decision='suspended') and not (v_row.status='suspended' and p_decision='active') then
    raise exception 'تمت مراجعة هذا الطلب مسبقاً';
  end if;
  v_code:=coalesce(v_row.membership_code,'NXM-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)));
  update public.nexora_delivery_customer_memberships
  set status=p_decision, membership_code=case when p_decision='active' then v_code else membership_code end,
      reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
  where id=p_membership_id;
  insert into public.notifications(user_id,actor_id,type,content,is_read)
  values(v_row.user_id,auth.uid(),'delivery_membership_status',
    case p_decision when 'active' then 'تمت الموافقة على عضويتك الدائمة في NEXORA Delivery. رقم عضويتك: '||v_code
      when 'rejected' then 'نعتذر، لم تتم الموافقة على طلب العضوية الدائمة حالياً.'
      else 'تم إيقاف عضويتك الدائمة مؤقتاً. يرجى التواصل مع إدارة NEXORA.' end,false);
  return p_decision;
end;
$function$;

CREATE OR REPLACE FUNCTION public.nexora_delivery_upsert_zone_pricing(p_wilaya text, p_municipality text, p_courier_rate numeric, p_platform_rate numeric, p_enabled boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_row public.nexora_delivery_zone_pricing%rowtype;
  v_wilaya text := nullif(btrim(coalesce(p_wilaya,'')),'');
  v_municipality text := btrim(coalesce(p_municipality,''));
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if auth.uid() <> '3ec455f7-810c-42db-a51c-534393ba2856'::uuid
     and coalesce((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean,true)=false then
    raise exception 'Account verification required' using errcode='42501';
  end if;
  if not public.nexora_is_delivery_owner() and not exists (
    select 1 from public.nexora_delivery_staff s
    where s.user_id=auth.uid() and s.is_active=true and s.can_manage_prices=true
  ) then
    raise exception 'ليست لديك صلاحية إدارة أسعار التوصيل' using errcode='42501';
  end if;
  if v_wilaya is null then raise exception 'أدخل الولاية'; end if;
  if p_courier_rate is null or p_platform_rate is null
     or p_courier_rate < 0 or p_platform_rate < 0 then
    raise exception 'أدخل أسعاراً صحيحة غير سالبة';
  end if;
  insert into public.nexora_delivery_zone_pricing
    (wilaya,municipality,courier_rate_per_km,platform_rate_per_km,is_enabled,created_by,updated_at)
  values
    (v_wilaya,v_municipality,round(p_courier_rate,2),round(p_platform_rate,2),coalesce(p_enabled,true),auth.uid(),now())
  on conflict (lower(btrim(wilaya)), lower(btrim(coalesce(municipality,''))))
  do update set courier_rate_per_km=excluded.courier_rate_per_km,
                platform_rate_per_km=excluded.platform_rate_per_km,
                is_enabled=excluded.is_enabled,
                created_by=auth.uid(),
                updated_at=now()
  returning * into v_row;
  return to_jsonb(v_row);
end;
$function$;