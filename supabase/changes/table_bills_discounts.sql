-- Prepared schema change: table bill editing, whole-bill discounts, and owner store setup.
-- No existing bill/payment data is rewritten by this script.
-- Apply through the project's migration process after rollback-only verification.

alter table public.orders add column if not exists discount_type text;
alter table public.orders add column if not exists discount_value numeric;
alter table public.orders add constraint orders_discount_type_value_check
 check ((discount_type is null and discount_value is null) or
        (discount_type in ('baht','percent') and discount_value is not null and
         discount_value >= 0 and discount_value <= 99999999.99 and
         discount_value = round(discount_value,2) and
         (discount_type <> 'percent' or discount_value <= 100)));

create table wana_private.bill_mutation_requests (
 store_id uuid not null references public.stores(id),
 request_id uuid not null,
 employee_id uuid not null references public.employees(id),
 created_at timestamptz not null default now(),
 payload jsonb not null,
 result jsonb not null,
 primary key (store_id,request_id)
);
alter table wana_private.bill_mutation_requests enable row level security;
revoke all on table wana_private.bill_mutation_requests from public,anon,authenticated;

-- An opaque concurrency token, not an authentication credential.
-- Kitchen progress alone does not invalidate an editable bill; cancellation does.
create function wana_private.order_revision(p_store uuid,p_order uuid)
returns text language sql stable security invoker set search_path to '' as $$
 select md5(jsonb_build_object(
  'id',o.id,'status',o.status,'table_id',o.table_id,'channel',o.channel,
  'discount',o.discount,'discount_type',o.discount_type,'discount_value',o.discount_value,
  'items',coalesce((select jsonb_agg(jsonb_build_object(
   'id',i.id,'menu_item_id',i.menu_item_id,'station_id',i.station_id,
   'name',i.item_name,'quantity',i.quantity,'unit_price',i.unit_price,'note',i.note,
   'cancelled',i.kitchen_status='cancelled',
   'options',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'option_id',x.option_id,'name',x.option_name,'price_delta',x.price_delta) order by x.id)
                      from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),'[]'::jsonb)
  ) order by i.id) from public.order_items i where i.store_id=p_store and i.order_id=o.id),'[]'::jsonb),
  'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'status',p.status,'amount',p.amount) order by p.id)
                       from public.payments p where p.store_id=p_store and p.order_id=o.id),'[]'::jsonb)
 )::text) from public.orders o where o.store_id=p_store and o.id=p_order
$$;
revoke all on function wana_private.order_revision(uuid,uuid) from public,anon,authenticated;

create function wana_private.order_edit_snapshot(p_store uuid,p_order uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare result jsonb;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'orders.read') then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 select jsonb_build_object(
  'id',o.id,'order_no',o.order_no,'status',o.status,'channel',o.channel,'table_id',o.table_id,
  'revision',wana_private.order_revision(p_store,o.id),
  'subtotal',b.subtotal,'discount',o.discount,'discount_type',o.discount_type,'discount_value',o.discount_value,
  'total',greatest(b.subtotal-o.discount,0),'paid',b.paid,
  'can_edit',o.status in ('open','confirmed') and not b.has_payment and wana_private.has_permission(p_store,'orders.write'),
  'can_reduce',o.status in ('open','confirmed') and not b.has_payment and wana_private.has_permission(p_store,'orders.write') and wana_private.has_permission(p_store,'orders.cancel'),
  'items',coalesce((select jsonb_agg(jsonb_build_object(
   'id',i.id,'menu_item_id',i.menu_item_id,'station_id',i.station_id,'item_name',i.item_name,
   'quantity',i.quantity,'unit_price',i.unit_price,'note',i.note,'kitchen_status',i.kitchen_status,
   'options',coalesce((select jsonb_agg(jsonb_build_object('option_id',x.option_id,'option_name',x.option_name,'price_delta',x.price_delta) order by x.id)
                       from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),'[]'::jsonb)
  ) order by i.created_at,i.id) from public.order_items i where i.store_id=p_store and i.order_id=o.id),'[]'::jsonb)
 ) into result
 from public.orders o cross join lateral (
  select coalesce((select sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))) from public.order_items i where i.store_id=p_store and i.order_id=o.id and i.kitchen_status<>'cancelled'),0) as subtotal,
   coalesce((select sum(p.amount) from public.payments p where p.store_id=p_store and p.order_id=o.id and p.status='confirmed'),0) as paid,
   exists(select 1 from public.payments p where p.store_id=p_store and p.order_id=o.id and p.status in ('pending','confirmed')) as has_payment
 ) b where o.store_id=p_store and o.id=p_order;
 if result is null then raise exception 'Order unavailable'; end if;
 return result;
end $$;
revoke all on function wana_private.order_edit_snapshot(uuid,uuid) from public,anon,authenticated;
grant execute on function wana_private.order_edit_snapshot(uuid,uuid) to authenticated;
create function public.wana_order_edit_snapshot(p_store uuid,p_order uuid)
returns jsonb language sql security invoker set search_path to '' as $$ select wana_private.order_edit_snapshot(p_store,p_order) $$;
revoke all on function public.wana_order_edit_snapshot(uuid,uuid) from public,anon,authenticated;
grant execute on function public.wana_order_edit_snapshot(uuid,uuid) to authenticated;

create function wana_private.edit_order_items(
 p_store uuid,p_order uuid,p_request uuid,p_expected_revision text,p_updates jsonb,p_additions jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
 emp uuid; bill public.orders%rowtype; prior jsonb; result jsonb; payload jsonb;
 saved wana_private.bill_mutation_requests%rowtype; ln jsonb; row_item public.order_items%rowtype;
 item record; grp record; ids uuid[]; qty integer; note text; picked integer; line_id uuid;
 amount numeric; subtotal numeric; reduction numeric; added uuid[]:=array[]::uuid[];
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'orders.read') or not wana_private.has_permission(p_store,'orders.write') then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 emp:=wana_private.employee_id();
 if emp is null or p_request is null or p_order is null or p_expected_revision is null or length(p_expected_revision)<>32 then raise exception 'Invalid request'; end if;
 if jsonb_typeof(p_updates) is distinct from 'array' or jsonb_typeof(p_additions) is distinct from 'array' then raise exception 'Invalid items'; end if;
 if jsonb_array_length(p_updates)>100 or jsonb_array_length(p_additions)>100 or jsonb_array_length(p_updates)+jsonb_array_length(p_additions)=0 or octet_length(p_updates::text)+octet_length(p_additions::text)>100000 then raise exception 'Invalid items'; end if;
 payload:=jsonb_build_object('operation','edit_items','order_id',p_order,'revision',p_expected_revision,'updates',p_updates,'additions',p_additions);
 perform pg_advisory_xact_lock(hashtextextended(p_store::text,1));
 select * into saved from wana_private.bill_mutation_requests where store_id=p_store and request_id=p_request;
 if found then
  if saved.employee_id is distinct from emp or saved.payload is distinct from payload then raise exception 'Invalid retry'; end if;
  return saved.result||jsonb_build_object('existing',true);
 end if;
 select * into bill from public.orders where store_id=p_store and id=p_order for update;
 if not found or bill.status not in ('open','confirmed') then raise exception 'Order unavailable'; end if;
 if exists(select 1 from public.payments where store_id=p_store and order_id=p_order and status in ('pending','confirmed')) then raise exception 'Order has payment; refund must be handled first'; end if;
 if p_expected_revision is distinct from wana_private.order_revision(p_store,p_order) then raise exception 'Bill changed; reload bill' using errcode='PT409'; end if;
 prior:=wana_private.order_edit_snapshot(p_store,p_order);
 if (select count(distinct value->>'item_id') from jsonb_array_elements(p_updates))<>jsonb_array_length(p_updates) then raise exception 'Duplicate item'; end if;
 for ln in select value from jsonb_array_elements(p_updates) loop
  if jsonb_typeof(ln)<>'object' or coalesce(ln->>'quantity','') !~ '^[0-9]{1,2}$' then raise exception 'Invalid quantity'; end if;
  qty:=(ln->>'quantity')::integer;
  select * into row_item from public.order_items where store_id=p_store and order_id=p_order and id=(ln->>'item_id')::uuid;
  if not found or row_item.kitchen_status='cancelled' then raise exception 'Item unavailable'; end if;
  if qty<row_item.quantity and not wana_private.has_permission(p_store,'orders.cancel') then raise exception 'Cancellation requires manager permission' using errcode='42501'; end if;
  if qty=0 then
   update public.order_items set kitchen_status='cancelled' where store_id=p_store and id=row_item.id;
  else
   update public.order_items set quantity=qty where store_id=p_store and id=row_item.id;
  end if;
 end loop;
 if jsonb_array_length(p_additions)>0 and not wana_private.has_permission(p_store,'menu.read') then raise exception 'Not authorized' using errcode='42501'; end if;
 for ln in select value from jsonb_array_elements(p_additions) loop
  if jsonb_typeof(ln)<>'object' or coalesce(ln->>'quantity','') !~ '^[0-9]{1,2}$' or jsonb_typeof(ln->'option_ids') is distinct from 'array' or jsonb_array_length(ln->'option_ids')>100 then raise exception 'Invalid line'; end if;
  qty:=(ln->>'quantity')::integer; note:=nullif(btrim(coalesce(ln->>'note','')),'');
  if qty not between 1 and 99 or length(coalesce(note,''))>300 then raise exception 'Invalid quantity or note'; end if;
  select m.id,m.name,m.price,coalesce(m.station_id,c.station_id) as station_id into item
   from public.menu_items m join public.menu_categories c on c.id=m.category_id and c.store_id=m.store_id
   left join public.menu_categories parent on parent.id=c.parent_id and parent.store_id=c.store_id
   where m.id=(ln->>'menu_item_id')::uuid and m.store_id=p_store and m.active and m.archived_at is null and c.active and
    (c.parent_id is null or (parent.id is not null and parent.active));
  if not found then raise exception 'Menu unavailable'; end if;
  if item.station_id is null or not exists(select 1 from public.kitchen_stations s where s.id=item.station_id and s.store_id=p_store and s.active) then raise exception 'Missing kitchen station'; end if;
  select coalesce(array_agg(value::uuid),array[]::uuid[]) into ids from jsonb_array_elements_text(ln->'option_ids');
  if cardinality(ids)<>(select count(distinct x) from unnest(ids) x) then raise exception 'Duplicate options'; end if;
  if cardinality(ids)<>(select count(*) from public.menu_options op join public.menu_option_groups g on g.id=op.group_id and g.store_id=op.store_id where op.id=any(ids) and op.store_id=p_store and op.active and g.menu_item_id=item.id) then raise exception 'Option unavailable'; end if;
  for grp in select * from public.menu_option_groups where store_id=p_store and menu_item_id=item.id loop
   select count(*) into picked from public.menu_options where store_id=p_store and group_id=grp.id and id=any(ids) and active;
   if picked<grp.min_choices or picked>grp.max_choices then raise exception 'Invalid number of choices'; end if;
  end loop;
  select item.price+coalesce(sum(price_delta),0) into amount from public.menu_options where store_id=p_store and id=any(ids);
  if amount::text !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' or coalesce(ln->>'expected_unit_total','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' or (ln->>'expected_unit_total')::numeric is distinct from amount then raise exception 'Price changed; reload menu'; end if;
  insert into public.order_items(store_id,order_id,menu_item_id,station_id,item_name,quantity,unit_price,note,kitchen_status)
   values(p_store,p_order,item.id,item.station_id,item.name,qty,item.price,note,'queued') returning id into line_id;
  insert into public.order_item_options(store_id,order_item_id,option_id,option_name,price_delta)
   select p_store,line_id,id,name,price_delta from public.menu_options where store_id=p_store and id=any(ids);
  added:=array_append(added,line_id);
 end loop;
 if (select count(*) from public.order_items where store_id=p_store and order_id=p_order and kitchen_status<>'cancelled')>100 then raise exception 'Too many items'; end if;
 select coalesce(sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))),0)
  into subtotal from public.order_items i where i.store_id=p_store and i.order_id=p_order and i.kitchen_status<>'cancelled';
 reduction:=case when bill.discount_type='percent' then round(subtotal*bill.discount_value/100,2) else least(bill.discount,subtotal) end;
 update public.orders set discount=reduction,
  discount_value=case when discount_type='baht' then reduction else discount_value end
  where store_id=p_store and id=p_order;
 if not exists(select 1 from public.order_items where store_id=p_store and order_id=p_order and kitchen_status<>'cancelled') then
  update public.orders set status='cancelled',closed_at=now() where store_id=p_store and id=p_order;
 end if;
 result:=wana_private.order_edit_snapshot(p_store,p_order)||jsonb_build_object('request_id',p_request,'added_item_ids',to_jsonb(added),'existing',false);
 insert into public.audit_events(store_id,employee_id,action,entity_type,entity_id,details)
  values(p_store,emp,'orders.edit_items','order',p_order,jsonb_build_object('request_id',p_request,'before',prior,'after',result));
 insert into wana_private.bill_mutation_requests(store_id,request_id,employee_id,payload,result) values(p_store,p_request,emp,payload,result);
 return result;
end $$;
revoke all on function wana_private.edit_order_items(uuid,uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function wana_private.edit_order_items(uuid,uuid,uuid,text,jsonb,jsonb) to authenticated;
create function public.wana_edit_order_items(p_store uuid,p_order uuid,p_request uuid,p_expected_revision text,p_updates jsonb,p_additions jsonb)
returns jsonb language sql security invoker set search_path to '' as $$ select wana_private.edit_order_items(p_store,p_order,p_request,p_expected_revision,p_updates,p_additions) $$;
revoke all on function public.wana_edit_order_items(uuid,uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.wana_edit_order_items(uuid,uuid,uuid,text,jsonb,jsonb) to authenticated;

create function wana_private.set_bill_discount(p_store uuid,p_request uuid,p_order_ids uuid[],p_type text,p_value numeric,p_expected jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
 emp uuid; payload jsonb; saved wana_private.bill_mutation_requests%rowtype; b public.orders%rowtype;
 expected jsonb; item_total numeric; subtotal_cents numeric:=0; discount_cents numeric; running_cents numeric:=0;
 prior_allocated numeric:=0; allocated numeric; allocation jsonb:='[]'::jsonb; result jsonb;
 n integer; matched integer:=0; common_table uuid; rows jsonb;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'payments.read') or not wana_private.has_permission(p_store,'payments.write') then raise exception 'Not authorized' using errcode='42501'; end if;
 emp:=wana_private.employee_id(); n:=cardinality(p_order_ids);
 if emp is null or p_request is null or n is null or n not between 1 and 100 or array_position(p_order_ids,null) is not null or (select count(distinct x) from unnest(p_order_ids)x)<>n then raise exception 'Invalid bills'; end if;
 if p_type is null or p_type not in ('baht','percent') or p_value is null or p_value::text !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' or (p_type='percent' and p_value>100) then raise exception 'Invalid discount'; end if;
 if jsonb_typeof(p_expected) is distinct from 'array' or jsonb_array_length(p_expected)<>n or octet_length(p_expected::text)>30000 or (select count(distinct value->>'order_id') from jsonb_array_elements(p_expected))<>n then raise exception 'Invalid expected bills'; end if;
 select array_agg(x order by x) into p_order_ids from unnest(p_order_ids)x;
 payload:=jsonb_build_object('operation','discount','orders',to_jsonb(p_order_ids),'type',p_type,'value',p_value,'expected',p_expected);
 perform pg_advisory_xact_lock(hashtextextended(p_store::text,1));
 select * into saved from wana_private.bill_mutation_requests where store_id=p_store and request_id=p_request;
 if found then
  if saved.employee_id is distinct from emp or saved.payload is distinct from payload then raise exception 'Invalid retry'; end if;
  return saved.result||jsonb_build_object('existing',true);
 end if;
 for b in select * from public.orders where store_id=p_store and id=any(p_order_ids) order by id for update loop
  matched:=matched+1;
  if b.status not in ('open','confirmed') then raise exception 'Order unavailable'; end if;
  if n>1 then
   if b.table_id is null or b.channel<>'dine_in' then raise exception 'Bills must be from the same table'; end if;
   if matched=1 then common_table:=b.table_id; elsif common_table<>b.table_id then raise exception 'Bills must be from the same table'; end if;
  end if;
  if exists(select 1 from public.payments where store_id=p_store and order_id=b.id and status in ('pending','confirmed')) then raise exception 'Order has payment; refund must be handled first'; end if;
  select value into expected from jsonb_array_elements(p_expected) where value->>'order_id'=b.id::text;
  if expected is null or expected->>'revision' is distinct from wana_private.order_revision(p_store,b.id) then raise exception 'Bill changed; reload bill' using errcode='PT409'; end if;
  if not exists(select 1 from public.order_items where store_id=p_store and order_id=b.id and kitchen_status<>'cancelled') then raise exception 'Empty order'; end if;
  select coalesce(sum(i.quantity*(i.unit_price+coalesce((select sum(x.price_delta) from public.order_item_options x where x.store_id=p_store and x.order_item_id=i.id),0))),0) into item_total
   from public.order_items i where i.store_id=p_store and i.order_id=b.id and i.kitchen_status<>'cancelled';
  item_total:=round(item_total*100);
  subtotal_cents:=subtotal_cents+item_total;
  allocation:=allocation||jsonb_build_array(jsonb_build_object('order_id',b.id,'subtotal_cents',item_total,'prior_discount',b.discount));
 end loop;
 if matched<>n then raise exception 'Order unavailable'; end if;
 discount_cents:=case when p_type='percent' then round(subtotal_cents*p_value/100) else round(p_value*100) end;
 if discount_cents>subtotal_cents then raise exception 'Discount exceeds bill total'; end if;
 -- Cumulative integer-cent allocation keeps the selected total exact, including odd cents.
 for expected in select value from jsonb_array_elements(allocation) loop
  running_cents:=running_cents+(expected->>'subtotal_cents')::numeric;
  allocated:=case when subtotal_cents=0 then 0 else floor(discount_cents*running_cents/subtotal_cents)-prior_allocated end;
  prior_allocated:=prior_allocated+allocated;
  update public.orders set discount=allocated/100,discount_type=p_type,
   discount_value=case when p_type='percent' then p_value else allocated/100 end
   where store_id=p_store and id=(expected->>'order_id')::uuid;
 end loop;
 select coalesce(jsonb_agg(value order by value->>'id'),'[]'::jsonb) into rows
  from jsonb_array_elements(wana_private.payment_board(p_store)) where (value->>'id')::uuid=any(p_order_ids);
 result:=jsonb_build_object('request_id',p_request,'orders',rows,'subtotal',subtotal_cents/100,'discount',discount_cents/100,'total',(subtotal_cents-discount_cents)/100,'existing',false);
 insert into public.audit_events(store_id,employee_id,action,entity_type,entity_id,details)
  values(p_store,emp,'payments.discount','order',p_order_ids[1],jsonb_build_object('request_id',p_request,'type',p_type,'value',p_value,'before',allocation,'after',rows));
 insert into wana_private.bill_mutation_requests(store_id,request_id,employee_id,payload,result) values(p_store,p_request,emp,payload,result);
 return result;
end $$;
revoke all on function wana_private.set_bill_discount(uuid,uuid,uuid[],text,numeric,jsonb) from public,anon,authenticated;
grant execute on function wana_private.set_bill_discount(uuid,uuid,uuid[],text,numeric,jsonb) to authenticated;
create function public.wana_set_bill_discount(p_store uuid,p_request uuid,p_order_ids uuid[],p_type text,p_value numeric,p_expected jsonb)
returns jsonb language sql security invoker set search_path to '' as $$ select wana_private.set_bill_discount(p_store,p_request,p_order_ids,p_type,p_value,p_expected) $$;
revoke all on function public.wana_set_bill_discount(uuid,uuid,uuid[],text,numeric,jsonb) from public,anon,authenticated;
grant execute on function public.wana_set_bill_discount(uuid,uuid,uuid[],text,numeric,jsonb) to authenticated;

create function wana_private.create_store(p_name text,p_client_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare emp uuid; owner_role uuid; clean_name text; payload jsonb; result jsonb; saved wana_private.bill_mutation_requests%rowtype;
begin
 emp:=wana_private.employee_id();
 if auth.uid() is null or emp is null or not exists(
  select 1 from public.employee_stores es join public.roles r on r.id=es.role_id join public.stores s on s.id=es.store_id
  where es.employee_id=emp and r.code='owner' and s.active
 ) then raise exception 'Owner permission required' using errcode='42501'; end if;
 clean_name:=btrim(coalesce(p_name,''));
 if p_client_id is null or char_length(clean_name) not between 1 and 100 then raise exception 'Invalid store name'; end if;
 payload:=jsonb_build_object('operation','create_store','name',clean_name);
 perform pg_advisory_xact_lock(hashtextextended(p_client_id::text,1));
 select * into saved from wana_private.bill_mutation_requests where store_id=p_client_id and request_id=p_client_id;
 if found then
  if saved.employee_id is distinct from emp or saved.payload is distinct from payload then raise exception 'Invalid retry'; end if;
  return saved.result||jsonb_build_object('existing',true);
 end if;
 if exists(select 1 from public.stores where id=p_client_id) then raise exception 'Invalid request'; end if;
 select id into strict owner_role from public.roles where code='owner';
 insert into public.stores(id,name) values(p_client_id,clean_name);
 insert into public.employee_stores(employee_id,store_id,role_id) values(emp,p_client_id,owner_role);
 result:=jsonb_build_object('id',p_client_id,'name',clean_name,'timezone','Asia/Bangkok','active',true,'existing',false);
 insert into public.audit_events(store_id,employee_id,action,entity_type,entity_id,details)
  values(p_client_id,emp,'stores.create','store',p_client_id,jsonb_build_object('name',clean_name));
 insert into wana_private.bill_mutation_requests(store_id,request_id,employee_id,payload,result) values(p_client_id,p_client_id,emp,payload,result);
 return result;
end $$;
revoke all on function wana_private.create_store(text,uuid) from public,anon,authenticated;
grant execute on function wana_private.create_store(text,uuid) to authenticated;
create function public.wana_create_store(p_name text,p_client_id uuid)
returns jsonb language sql security invoker set search_path to '' as $$ select wana_private.create_store(p_name,p_client_id) $$;
revoke all on function public.wana_create_store(text,uuid) from public,anon,authenticated;
grant execute on function public.wana_create_store(text,uuid) to authenticated;
