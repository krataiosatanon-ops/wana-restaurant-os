-- Cash tender details and supported payment methods. Existing transactions remain unchanged.
create temporary table wana_payment_before on commit drop as
select id,store_id,order_id,method,amount,status,confirmed_by,confirmed_at,reference,batch_id,batch_line,settlement_status from public.payments;

alter table public.payments add column if not exists cash_received numeric(12,2);
alter table public.payments add column if not exists cash_change numeric(12,2);
alter table public.payments add constraint payments_cash_tender_check check (
 (cash_received is null and cash_change is null)
 or (method='cash' and cash_received is not null and cash_change is not null
     and cash_received>=amount and cash_change=cash_received-amount and cash_change>=0)
);

CREATE OR REPLACE FUNCTION wana_private.record_split_payment(p_store uuid, p_order uuid, p_batch uuid, p_lines jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare emp uuid; bill public.orders%rowtype; total numeric; paid numeric; batch_total numeric:=0; line jsonb; method text; amt numeric; ref text; idx integer:=0; saved public.payments%rowtype; existing_count integer; received_cash numeric; change_cash numeric;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'payments.read') or not wana_private.has_permission(p_store,'payments.write') then raise exception 'Not authorized' using errcode='42501'; end if;
 emp:=wana_private.employee_id();
 if emp is null or p_batch is null or p_order is null or p_lines is null or jsonb_typeof(p_lines)<>'array' then raise exception 'Invalid payment'; end if;
 if jsonb_array_length(p_lines) not between 1 and 20 or octet_length(p_lines::text)>20000 then raise exception 'Invalid payment'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_store::text,1));
 select * into bill from public.orders where store_id=p_store and id=p_order for update;
 if not found then raise exception 'Order unavailable'; end if;
 select count(*) into existing_count from public.payments where store_id=p_store and batch_id=p_batch;
 if existing_count>0 and existing_count<>jsonb_array_length(p_lines) then raise exception 'Invalid retry'; end if;
 for line in select value from jsonb_array_elements(p_lines) loop
  idx:=idx+1;
  method:=line->>'method';ref:=nullif(btrim(coalesce(line->>'reference','')),'');
  if method is null or method not in ('cash','qr','transfer','card','other','thai_chuai_thai_customer','thai_chuai_thai_support') or coalesce(line->>'amount','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' or length(coalesce(ref,''))>150 then raise exception 'Invalid payment line'; end if;
  amt:=(line->>'amount')::numeric;
  if amt<=0 or (method in ('thai_chuai_thai_customer','thai_chuai_thai_support') and ref is null) then raise exception 'Invalid amount or missing reference'; end if;
  if existing_count=0 and method in ('card','other') then raise exception 'Payment method not supported'; end if;
  received_cash:=null; change_cash:=null;
  if line ? 'cash_received' then
   if method<>'cash' or coalesce(line->>'cash_received','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' then raise exception 'Invalid cash received'; end if;
   received_cash:=(line->>'cash_received')::numeric;
   if received_cash<amt then raise exception 'Cash received is insufficient'; end if;
   change_cash:=received_cash-amt;
  end if;
  if existing_count>0 then
   select * into saved from public.payments p where p.store_id=p_store and p.batch_id=p_batch and p.batch_line=idx;
   if not found or saved.order_id is distinct from p_order or saved.confirmed_by is distinct from emp or saved.method is distinct from method or saved.amount is distinct from amt or saved.reference is distinct from ref or saved.cash_received is distinct from received_cash or saved.cash_change is distinct from change_cash then raise exception 'Invalid retry'; end if;
  end if;
  batch_total:=batch_total+amt;
 end loop;
 if existing_count=0 and bill.status not in ('open','confirmed') then raise exception 'Order unavailable'; end if;
 if existing_count=0 and not exists(select 1 from public.order_items i where i.store_id=p_store and i.order_id=p_order and i.kitchen_status<>'cancelled') then raise exception 'Empty order'; end if;
 select greatest(coalesce(sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))),0)-bill.discount,0) into total from public.order_items i where i.store_id=p_store and i.order_id=p_order and i.kitchen_status<>'cancelled';
 select coalesce(sum(amount),0) into paid from public.payments where store_id=p_store and order_id=p_order and status='confirmed';
 if existing_count>0 then return jsonb_build_object('order_id',p_order,'batch_id',p_batch,'total',total,'paid',paid,'remaining',greatest(total-paid,0),'existing',true); end if;
 if paid+batch_total>total then raise exception 'Payment exceeds outstanding'; end if;
 idx:=0;
 for line in select value from jsonb_array_elements(p_lines) loop
  idx:=idx+1;method:=line->>'method';amt:=(line->>'amount')::numeric;ref:=nullif(btrim(coalesce(line->>'reference','')),'');
  received_cash:=case when line ? 'cash_received' then (line->>'cash_received')::numeric else null end;
  change_cash:=case when received_cash is not null then received_cash-amt else null end;
  insert into public.payments(store_id,order_id,method,amount,status,confirmed_by,confirmed_at,reference,batch_id,batch_line,settlement_status,cash_received,cash_change) values(p_store,p_order,method,amt,'confirmed',emp,now(),ref,p_batch,idx,case when method='thai_chuai_thai_support' then 'awaiting_settlement' else 'received' end,received_cash,change_cash);
 end loop;
 return jsonb_build_object('order_id',p_order,'batch_id',p_batch,'total',total,'paid',paid+batch_total,'remaining',total-paid-batch_total,'existing',false);
end; $function$;

CREATE OR REPLACE FUNCTION wana_private.payment_board(p_store uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'payments.read') then raise exception 'Not authorized' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'order_no',o.order_no,'status',o.status,'channel',o.channel,'table_name',t.name,'total',b.total,'paid',b.paid,'received',b.received,'remaining',greatest(b.total-b.paid,0),'can_close',b.total=b.paid and b.total>0 and not exists(select 1 from public.order_items i where i.store_id=p_store and i.order_id=o.id and i.kitchen_status not in ('served','cancelled')),'payments',coalesce((select jsonb_agg(jsonb_build_object('method',p.method,'amount',p.amount,'reference',p.reference,'settlement_status',p.settlement_status,'cash_received',p.cash_received,'cash_change',p.cash_change) order by p.created_at,p.id) from public.payments p where p.store_id=p_store and p.order_id=o.id and p.status='confirmed'),'[]'::jsonb)) order by o.order_no desc),'[]'::jsonb) into result
 from public.orders o left join public.dining_tables t on t.store_id=o.store_id and t.id=o.table_id
 cross join lateral (select greatest(coalesce((select sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))) from public.order_items i where i.store_id=p_store and i.order_id=o.id and i.kitchen_status<>'cancelled'),0)-o.discount,0) total,
 coalesce((select sum(p.amount) from public.payments p where p.store_id=p_store and p.order_id=o.id and p.status='confirmed'),0) paid,
 coalesce((select sum(p.amount) from public.payments p where p.store_id=p_store and p.order_id=o.id and p.status='confirmed' and p.settlement_status='received'),0) received) b
 where o.store_id=p_store and o.status in ('open','confirmed');
 return result;
end; $function$;

do $verify$
begin
 if exists (
  (select id,store_id,order_id,method,amount,status,confirmed_by,confirmed_at,reference,batch_id,batch_line,settlement_status from public.payments
   except select * from wana_payment_before)
  union all
  (select * from wana_payment_before except
   select id,store_id,order_id,method,amount,status,confirmed_by,confirmed_at,reference,batch_id,batch_line,settlement_status from public.payments)
 ) then raise exception 'Existing payments changed'; end if;
end;
$verify$;
notify pgrst,'reload schema';

