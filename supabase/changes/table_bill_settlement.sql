-- Financial closure is independent of production progress.
create or replace function wana_private.close_paid_order(p_store uuid,p_order uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare bill public.orders%rowtype; total numeric; paid numeric; emp uuid;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'payments.write') or not wana_private.has_permission(p_store,'payments.read') then raise exception 'Not authorized' using errcode='42501'; end if;
 emp:=wana_private.employee_id();
 perform pg_advisory_xact_lock(hashtextextended(p_store::text,1));
 select * into bill from public.orders where store_id=p_store and id=p_order for update;
 if not found or bill.status='cancelled' then raise exception 'Order unavailable'; end if;
 if bill.status='completed' then return jsonb_build_object('id',p_order,'status','completed','existing',true); end if;
 if not exists(select 1 from public.order_items where store_id=p_store and order_id=p_order and kitchen_status<>'cancelled') then raise exception 'Empty order'; end if;
 if exists(select 1 from public.payments where store_id=p_store and order_id=p_order and status='pending') then raise exception 'Pending payment requires confirmation first'; end if;
 select greatest(coalesce(sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))),0)-bill.discount,0)
 into total from public.order_items i where i.store_id=p_store and i.order_id=p_order and i.kitchen_status<>'cancelled';
 select coalesce(sum(amount),0) into paid from public.payments where store_id=p_store and order_id=p_order and status='confirmed';
 if total is null or total::text in ('NaN','Infinity','-Infinity') or paid<>total then raise exception 'Order not fully paid'; end if;
 update public.orders set status='completed',closed_at=now() where store_id=p_store and id=p_order;
 insert into public.audit_events(store_id,employee_id,action,entity_type,entity_id,details)
 values(p_store,emp,'orders.close_paid','order',p_order,jsonb_build_object('total',total,'paid',paid,'discount',bill.discount));
 return jsonb_build_object('id',p_order,'status','completed','existing',false);
end $$;

create or replace function wana_private.payment_board(p_store uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare result jsonb;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'payments.read') then raise exception 'Not authorized' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'order_no',o.order_no,'status',o.status,'channel',o.channel,'table_id',o.table_id,'table_name',t.name,'closed_at',o.closed_at,
  'revision',wana_private.order_revision(p_store,o.id),'subtotal',b.subtotal,'discount',o.discount,'discount_type',o.discount_type,'discount_value',o.discount_value,
  'total',greatest(b.subtotal-o.discount,0),'paid',b.paid,'received',b.received,'remaining',greatest(b.subtotal-o.discount-b.paid,0),
  'has_payment',b.has_payment,'can_discount',o.status in ('open','confirmed') and not b.has_payment and b.item_count>0 and wana_private.has_permission(p_store,'payments.write'),
  'can_close',o.status in ('open','confirmed') and b.item_count>0 and greatest(b.subtotal-o.discount,0)=b.paid and not b.has_pending,
  'payments',coalesce((select jsonb_agg(jsonb_build_object('method',p.method,'amount',p.amount,'reference',p.reference,'settlement_status',p.settlement_status,'cash_received',p.cash_received,'cash_change',p.cash_change) order by p.created_at,p.id)
    from public.payments p where p.store_id=p_store and p.order_id=o.id and p.status='confirmed'),'[]'::jsonb)
 ) order by o.order_no desc),'[]'::jsonb) into result
 from public.orders o left join public.dining_tables t on t.store_id=o.store_id and t.id=o.table_id
 cross join lateral (
  select coalesce((select sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))) from public.order_items i where i.store_id=p_store and i.order_id=o.id and i.kitchen_status<>'cancelled'),0) as subtotal,
   (select count(*) from public.order_items where store_id=p_store and order_id=o.id and kitchen_status<>'cancelled') as item_count,
   coalesce((select sum(amount) from public.payments where store_id=p_store and order_id=o.id and status='confirmed'),0) as paid,
   coalesce((select sum(amount) from public.payments where store_id=p_store and order_id=o.id and status='confirmed' and settlement_status='received'),0) as received,
   exists(select 1 from public.payments where store_id=p_store and order_id=o.id and status in ('pending','confirmed')) as has_payment,
   exists(select 1 from public.payments where store_id=p_store and order_id=o.id and status='pending') as has_pending
 ) b
 where o.store_id=p_store and (o.status in ('open','confirmed') or
  (o.status='completed' and o.closed_at>=((now() at time zone 'Asia/Bangkok')::date::timestamp at time zone 'Asia/Bangkok')));
 return result;
end $$;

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
 if p_lines->0 ? 'expected_revision' and (p_lines->0->>'expected_revision' is distinct from wana_private.order_revision(p_store,p_order)) then raise exception 'Bill changed; reload bill' using errcode='PT409'; end if;
 if exists(select 1 from public.payments where store_id=p_store and order_id=p_order and status='pending') then raise exception 'Pending payment requires confirmation first'; end if;
 if paid+batch_total>total then raise exception 'Payment exceeds outstanding'; end if;
 idx:=0;
 for line in select value from jsonb_array_elements(p_lines) loop
  idx:=idx+1;method:=line->>'method';amt:=(line->>'amount')::numeric;ref:=nullif(btrim(coalesce(line->>'reference','')),'');
  received_cash:=case when line ? 'cash_received' then (line->>'cash_received')::numeric else null end;
  change_cash:=case when received_cash is not null then received_cash-amt else null end;
  insert into public.payments(store_id,order_id,method,amount,status,confirmed_by,confirmed_at,reference,batch_id,batch_line,settlement_status,cash_received,cash_change) values(p_store,p_order,method,amt,'confirmed',emp,now(),ref,p_batch,idx,case when method='thai_chuai_thai_support' then 'awaiting_settlement' else 'received' end,received_cash,change_cash);
 end loop;
 if paid+batch_total=total then perform wana_private.close_paid_order(p_store,p_order); end if;
 return jsonb_build_object('order_id',p_order,'batch_id',p_batch,'total',total,'paid',paid+batch_total,'remaining',total-paid-batch_total,'status',case when paid+batch_total=total then 'completed' else bill.status end,'existing',false);
end; $function$
;

-- A shared transaction covers selected/full-table payments, including zero-net bills.
-- Legacy child batch IDs and old-client calls without revision tokens remain supported.
create function wana_private.record_table_payment_checked(p_store uuid,p_table uuid,p_batch uuid,p_plan jsonb,p_selected boolean)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
 emp uuid; payload jsonb; saved wana_private.bill_mutation_requests%rowtype;
 x jsonb; b jsonb; board jsonb; oid uuid; child uuid; n integer; existing integer:=0; cnt integer; positive_count integer;
 amount numeric; result jsonb; expected text; bill_ids uuid[]; closed_ids uuid[]:=array[]::uuid[];
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'payments.read') or not wana_private.has_permission(p_store,'payments.write') then raise exception 'Not authorized' using errcode='42501'; end if;
 emp:=wana_private.employee_id();
 if emp is null or p_table is null or p_batch is null or p_selected is null or jsonb_typeof(p_plan) is distinct from 'array' or jsonb_array_length(p_plan) not between 1 and 100 or octet_length(p_plan::text)>100000 then raise exception 'Invalid plan'; end if;
 n:=jsonb_array_length(p_plan);
 if (select count(distinct (value->>'order_id')::uuid) from jsonb_array_elements(p_plan))<>n then raise exception 'Duplicate order'; end if;
 payload:=jsonb_build_object('operation',case when p_selected then 'selected_table_payment' else 'table_payment' end,'table_id',p_table,'plan',p_plan);
 perform pg_advisory_xact_lock(hashtextextended(p_store::text,1));
 select * into saved from wana_private.bill_mutation_requests where store_id=p_store and request_id=p_batch;
 if found then
  if saved.employee_id is distinct from emp or saved.payload is distinct from payload then raise exception 'Invalid retry'; end if;
  return saved.result||jsonb_build_object('existing',true);
 end if;
 for x in select value from jsonb_array_elements(p_plan) order by value->>'order_id' loop
  oid:=(x->>'order_id')::uuid;
  if jsonb_typeof(x->'lines') is distinct from 'array' or jsonb_array_length(x->'lines')>20 then raise exception 'Invalid plan'; end if;
  perform 1 from public.orders where store_id=p_store and id=oid and table_id=p_table and channel='dine_in' for update;
  if not found then raise exception 'Order not in table'; end if;
  child:=md5((case when p_selected then 'selected:' else '' end)||p_batch::text||':'||oid::text)::uuid;
  if exists(select 1 from public.payments where store_id=p_store and batch_id=child) then existing:=existing+1; end if;
 end loop;
 if existing<>0 and existing<>n then raise exception 'Invalid retry'; end if;
 if existing=0 then
  board:=wana_private.payment_board(p_store);
  if not p_selected then
   if exists(select 1 from jsonb_array_elements(p_plan) j where j ? 'expected_revision' or j->'lines'->0 ? 'expected_revision') then
    select coalesce(array_agg((j->>'id')::uuid order by (j->>'id')::uuid),array[]::uuid[]) into bill_ids
     from jsonb_array_elements(board) j where j->>'table_id'=p_table::text and j->>'channel'='dine_in'
      and ((j->>'remaining')::numeric>0 or ((j->>'total')::numeric=0 and coalesce((j->>'can_close')::boolean,false)));
    if bill_ids is distinct from (select array_agg((j->>'order_id')::uuid order by (j->>'order_id')::uuid) from jsonb_array_elements(p_plan) j) then raise exception 'Table bill changed'; end if;
   else
    select count(*) into cnt from jsonb_array_elements(board) j where j->>'table_id'=p_table::text and j->>'channel'='dine_in' and (j->>'remaining')::numeric>0;
    select count(*) into positive_count from jsonb_array_elements(p_plan) j where jsonb_array_length(j->'lines')>0;
    if cnt<>positive_count then raise exception 'Table bill changed'; end if;
   end if;
  end if;
 end if;
 for x in select value from jsonb_array_elements(p_plan) loop
  oid:=(x->>'order_id')::uuid;
  child:=md5((case when p_selected then 'selected:' else '' end)||p_batch::text||':'||oid::text)::uuid;
  if existing=0 then
   select j into b from jsonb_array_elements(board) j where j->>'id'=oid::text and j->>'table_id'=p_table::text and j->>'channel'='dine_in';
   if b is null then raise exception 'Table bill changed'; end if;
   expected:=coalesce(x->>'expected_revision',x->'lines'->0->>'expected_revision');
   if expected is not null and expected is distinct from b->>'revision' then raise exception 'Bill changed; reload bill' using errcode='PT409'; end if;
   if jsonb_array_length(x->'lines')=0 then
    if (b->>'remaining')::numeric<>0 or not coalesce((b->>'can_close')::boolean,false) then raise exception 'Table bill changed'; end if;
    perform wana_private.close_paid_order(p_store,oid);
    closed_ids:=array_append(closed_ids,oid);
    continue;
   end if;
   select sum((value->>'amount')::numeric) into amount from jsonb_array_elements(x->'lines');
   if amount is null or amount<=0 or amount<>(b->>'remaining')::numeric then raise exception 'Table bill changed'; end if;
  end if;
  result:=wana_private.record_split_payment(p_store,oid,child,x->'lines');
  if existing=0 and (result->>'remaining')::numeric<>0 then raise exception 'Incomplete payment'; end if;
  closed_ids:=array_append(closed_ids,oid);
 end loop;
 result:=jsonb_build_object('batch_id',p_batch,'remaining',0,'order_ids',to_jsonb(closed_ids),'existing',existing=n);
 insert into wana_private.bill_mutation_requests(store_id,request_id,employee_id,payload,result) values(p_store,p_batch,emp,payload,result);
 return result;
end $$;
revoke all on function wana_private.record_table_payment_checked(uuid,uuid,uuid,jsonb,boolean) from public,anon,authenticated;

create or replace function wana_private.record_selected_table_payment(p_store uuid,p_table uuid,p_batch uuid,p_plan jsonb)
returns jsonb language sql security definer set search_path to '' as $$ select wana_private.record_table_payment_checked(p_store,p_table,p_batch,p_plan,true) $$;
create or replace function wana_private.record_table_payment(p_store uuid,p_table uuid,p_batch uuid,p_plan jsonb)
returns jsonb language sql security definer set search_path to '' as $$ select wana_private.record_table_payment_checked(p_store,p_table,p_batch,p_plan,false) $$;

