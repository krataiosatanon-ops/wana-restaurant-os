-- Integration tests against the actual project schema, with no lasting writes.
-- For pre-deployment verification, replace the marker below with the proposed
-- table_bills_discounts.sql and table_bill_settlement.sql, in that order.
-- Never remove BEGIN/ROLLBACK. All test orders have explicit negative identity
-- values, so these tests do not advance the live order-number sequence.
-- Existing employee identities are selected only inside this transaction;
-- no real orders, payments, stores, memberships, or employees are changed.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '55s';
-- __WANA_PENDING_SCHEMA__

create temporary table wana_workflow_results (check_name text primary key) on commit drop;
create temporary table wana_workflow_context (
 owner_employee uuid, owner_auth uuid, staff_employee uuid, staff_auth uuid,
 store_id uuid, foreign_store_id uuid, foreign_order_id uuid,
 table_a uuid, table_b uuid, table_selected uuid, table_full uuid, table_zeros uuid,
 station_id uuid, category_id uuid, menu_id uuid, archived_menu_id uuid,
 option_id uuid, group_id uuid
) on commit drop;
create temporary table wana_workflow_orders (
 key text primary key, id uuid not null, item_id uuid not null,
 table_id uuid not null, unit_price numeric not null
) on commit drop;

do $setup$
declare c record; owner_role uuid; cashier_role uuid; foreign_station uuid:=gen_random_uuid();
 foreign_category uuid:=gen_random_uuid(); foreign_menu uuid:=gen_random_uuid();
begin
 insert into wana_workflow_context
 select
  (select e.id from public.employees e where e.active and e.auth_user_id is not null and exists(select 1 from public.employee_stores es join public.roles r on r.id=es.role_id join public.stores s on s.id=es.store_id where es.employee_id=e.id and r.code='owner' and s.active) order by e.id limit 1),
  null,
  (select e.id from public.employees e where e.active and e.auth_user_id is not null and not exists(select 1 from public.employee_stores es join public.roles r on r.id=es.role_id where es.employee_id=e.id and r.code='owner') order by e.id limit 1),
  null,
  gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),
  gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),
  gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid();
 update wana_workflow_context x set owner_auth=(select auth_user_id from public.employees where id=x.owner_employee),staff_auth=(select auth_user_id from public.employees where id=x.staff_employee);
 select * into c from wana_workflow_context;
 if c.owner_auth is null or c.staff_auth is null then raise exception 'Fixtures require one active owner and one active non-owner'; end if;
 select id into strict owner_role from public.roles where code='owner';
 select id into strict cashier_role from public.roles where code='cashier';
 insert into public.stores(id,name) values(c.store_id,'ROLLBACK ONLY workflow test'),(c.foreign_store_id,'ROLLBACK ONLY inaccessible store');
 insert into public.employee_stores(employee_id,store_id,role_id) values(c.owner_employee,c.store_id,owner_role),(c.staff_employee,c.store_id,cashier_role);
 insert into public.dining_tables(id,store_id,name) values
  (c.table_a,c.store_id,'Test A'),(c.table_b,c.store_id,'Test B'),
  (c.table_selected,c.store_id,'Selected group'),(c.table_full,c.store_id,'Full group'),(c.table_zeros,c.store_id,'Zero group');
 insert into public.kitchen_stations(id,store_id,name) values(c.station_id,c.store_id,'Test station'),(foreign_station,c.foreign_store_id,'Foreign station');
 insert into public.menu_categories(id,store_id,name,station_id) values(c.category_id,c.store_id,'Test category',c.station_id),(foreign_category,c.foreign_store_id,'Foreign category',foreign_station);
 insert into public.menu_items(id,store_id,category_id,name,price,active,archived_at) values
  (c.menu_id,c.store_id,c.category_id,'Test current menu',10.01,true,null),
  (c.archived_menu_id,c.store_id,c.category_id,'Test archived menu',10.01,false,now()),
  (foreign_menu,c.foreign_store_id,foreign_category,'Foreign menu',100,true,null);
 insert into public.menu_option_groups(id,store_id,menu_item_id,name,min_choices,max_choices) values(c.group_id,c.store_id,c.menu_id,'Test required option',1,1);
 insert into public.menu_options(id,store_id,group_id,name,price_delta) values(c.option_id,c.store_id,c.group_id,'Test option',0.04);
 insert into wana_workflow_orders(key,id,item_id,table_id,unit_price)
 select v.key,gen_random_uuid(),gen_random_uuid(),
  case v.group_key when 'b' then c.table_b when 'selected' then c.table_selected when 'full' then c.table_full when 'zeros' then c.table_zeros else c.table_a end,v.price
 from (values
  ('edit',100.00,'a'),('percent',200.00,'a'),('baht',100.00,'a'),
  ('cent_a',0.01,'a'),('cent_b',0.01,'a'),('cent_c',0.01,'a'),
  ('partial',100.00,'a'),('pending',100.00,'a'),('staff',100.00,'a'),
  ('archived',100.00,'a'),('zero_net',100.00,'a'),('free',0.00,'a'),
  ('automatic_close',100.00,'a'),('selected_positive',40.00,'selected'),
  ('selected_zero',20.00,'selected'),('selected_other',30.00,'selected'),
  ('full_positive',25.00,'full'),('full_zero',0.00,'full'),
  ('zero_group_free',0.00,'zeros'),('zero_group_discount',10.00,'zeros'),
  ('stale_payment',100.00,'a'),('overpayment',100.00,'a'),
  ('cross_table',10.00,'b'),('cancel_all',100.00,'a'),('empty',0.00,'a')
 ) v(key,price,group_key);
 insert into public.orders(id,store_id,order_no,table_id,channel,status,opened_by)
 overriding system value
 select x.id,c.store_id,-910000000-row_number() over(order by x.key),x.table_id,'dine_in','confirmed',c.owner_employee from wana_workflow_orders x;
 insert into public.order_items(id,store_id,order_id,menu_item_id,station_id,item_name,quantity,unit_price,note,kitchen_status)
 select x.item_id,c.store_id,x.id,c.menu_id,c.station_id,'Original sale snapshot',1,x.unit_price,'Keep original note','queued' from wana_workflow_orders x where key<>'empty';
 insert into public.orders(id,store_id,order_no,channel,status) overriding system value values(c.foreign_order_id,c.foreign_store_id,-910000999,'takeaway','confirmed');
 insert into public.order_items(store_id,order_id,menu_item_id,station_id,item_name,quantity,unit_price,kitchen_status)
 values(c.foreign_store_id,c.foreign_order_id,foreign_menu,foreign_station,'Foreign snapshot',1,100,'queued');
 insert into public.payments(store_id,order_id,method,amount,status)
 values(c.store_id,(select id from wana_workflow_orders where key='pending'),'transfer',10,'pending');
end $setup$;

create function pg_temp.wana_assert(p_name text,p_ok boolean)
returns void language plpgsql security invoker as $$
begin
 if p_ok is distinct from true then raise exception 'CHECK FAILED: %',p_name; end if;
 insert into pg_temp.wana_workflow_results(check_name) values(p_name);
end $$;
create function pg_temp.wana_reject(p_name text,p_sql text,p_state text default null,p_message text default null)
returns void language plpgsql security invoker as $$
declare rejected boolean:=false; actual_state text; actual_message text;
begin
 begin execute p_sql;
 exception when others then rejected:=true;get stacked diagnostics actual_state=returned_sqlstate,actual_message=message_text;
 end;
 if not rejected then raise exception 'CHECK FAILED: % was accepted',p_name; end if;
 if p_state is not null and actual_state<>p_state then raise exception 'CHECK FAILED: % returned state %, expected %: %',p_name,actual_state,p_state,actual_message; end if;
 if p_message is not null and actual_message not like p_message then raise exception 'CHECK FAILED: % returned unexpected error: %',p_name,actual_message; end if;
 insert into pg_temp.wana_workflow_results(check_name) values(p_name);
end $$;
create function pg_temp.wana_bill_id(p_key text)
returns uuid language sql stable security invoker as $$ select id from pg_temp.wana_workflow_orders where key=p_key $$;
create function pg_temp.wana_line_id(p_key text)
returns uuid language sql stable security invoker as $$ select item_id from pg_temp.wana_workflow_orders where key=p_key $$;
create function pg_temp.wana_snapshot(p_key text)
returns jsonb language sql stable security invoker as $$ select public.wana_order_edit_snapshot(c.store_id,o.id) from pg_temp.wana_workflow_context c cross join pg_temp.wana_workflow_orders o where o.key=p_key $$;
create function pg_temp.wana_expected(p_keys text[])
returns jsonb language sql stable security invoker as $$
 select jsonb_agg(jsonb_build_object('order_id',o.id,'revision',public.wana_order_edit_snapshot(c.store_id,o.id)->>'revision') order by o.id)
 from pg_temp.wana_workflow_context c cross join pg_temp.wana_workflow_orders o where o.key=any(p_keys)
$$;
grant select on wana_workflow_context,wana_workflow_orders to authenticated;
grant select,insert on wana_workflow_results to authenticated,anon;
set local role authenticated;

do $tests$
declare c record; r jsonb; replay jsonb; before jsonb; expected jsonb; updates jsonb; additions jsonb; plan jsonb;
 req uuid; oid uuid; created_store uuid:=gen_random_uuid(); rev text;
begin
 select * into c from pg_temp.wana_workflow_context;
 perform set_config('request.jwt.claim.sub',c.owner_auth::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c.owner_auth,'role','authenticated')::text,true);

 r:=public.wana_create_store('  ROLLBACK ONLY created store  ',created_store);
 perform pg_temp.wana_assert('owner can create a store with owner membership',r->>'id'=created_store::text and r->>'name'='ROLLBACK ONLY created store' and exists(select 1 from public.employee_stores es join public.roles ro on ro.id=es.role_id where es.store_id=created_store and es.employee_id=c.owner_employee and ro.code='owner'));
 replay:=public.wana_create_store('ROLLBACK ONLY created store',created_store);
 perform pg_temp.wana_assert('store creation replay creates exactly one store',(replay->>'existing')::boolean and (select count(*) from public.stores where id=created_store)=1);
 perform pg_temp.wana_reject('store request ID rejects a changed payload',format('select public.wana_create_store(%L,%L)','Different name',created_store),null,'Invalid retry');

 before:=pg_temp.wana_snapshot('edit');rev:=before->>'revision';req:=gen_random_uuid();oid:=pg_temp.wana_bill_id('edit');
 updates:=jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('edit'),'quantity',2));
 additions:=jsonb_build_array(jsonb_build_object('menu_item_id',c.menu_id,'quantity',2,'option_ids',jsonb_build_array(c.option_id),'note','New line note','expected_unit_total',10.05));
 r:=public.wana_edit_order_items(c.store_id,oid,req,rev,updates,additions);
 perform pg_temp.wana_assert('edit changes the existing bill and adds priced options',(r->>'id')::uuid=oid and (r->>'subtotal')::numeric=220.10 and jsonb_array_length(r->'items')=2 and jsonb_array_length(r->'added_item_ids')=1);
 perform pg_temp.wana_assert('quantity edit preserves original line snapshot',exists(select 1 from public.order_items where id=pg_temp.wana_line_id('edit') and quantity=2 and item_name='Original sale snapshot' and unit_price=100 and note='Keep original note' and station_id=c.station_id));
 perform pg_temp.wana_assert('added line retains station routing and option snapshot',exists(select 1 from public.order_items i join public.order_item_options op on op.order_item_id=i.id and op.store_id=i.store_id where i.id=(r->'added_item_ids'->>0)::uuid and i.order_id=oid and i.station_id=c.station_id and i.kitchen_status='queued' and i.note='New line note' and op.option_name='Test option' and op.price_delta=.04));
 replay:=public.wana_edit_order_items(c.store_id,oid,req,rev,updates,additions);
 perform pg_temp.wana_assert('edit replay does not duplicate lines',(replay->>'existing')::boolean and (select count(*) from public.order_items where store_id=c.store_id and order_id=oid)=2);
 perform pg_temp.wana_reject('edit retry rejects changed quantities',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,oid,req,rev,jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('edit'),'quantity',3)),additions),null,'Invalid retry');
 perform pg_temp.wana_reject('stale edit revision is rejected',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,oid,gen_random_uuid(),rev,updates,'[]'), 'PT409','Bill changed%');
 perform pg_temp.wana_reject('duplicate item updates are rejected',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,oid,gen_random_uuid(),pg_temp.wana_snapshot('edit')->>'revision',updates||updates,'[]'),null,'Duplicate item');
 perform set_config('request.jwt.claim.sub',c.staff_auth::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c.staff_auth,'role','authenticated')::text,true);
 perform pg_temp.wana_reject('edit retry cannot be replayed by another employee',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,oid,req,rev,updates,additions),null,'Invalid retry');
 perform set_config('request.jwt.claim.sub',c.owner_auth::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c.owner_auth,'role','authenticated')::text,true);

 expected:=pg_temp.wana_expected(array['baht']);req:=gen_random_uuid();
 r:=public.wana_set_bill_discount(c.store_id,req,array[pg_temp.wana_bill_id('baht')],'baht',12.34,expected);
 perform pg_temp.wana_assert('fixed baht discount produces the exact net bill',(r->>'subtotal')::numeric=100 and (r->>'discount')::numeric=12.34 and (r->>'total')::numeric=87.66);
 replay:=public.wana_set_bill_discount(c.store_id,req,array[pg_temp.wana_bill_id('baht')],'baht',12.34,expected);
 perform pg_temp.wana_assert('discount replay does not apply twice',(replay->>'existing')::boolean and (pg_temp.wana_snapshot('baht')->>'total')::numeric=87.66);
 perform pg_temp.wana_reject('discount retry rejects a changed value',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,12.35,%L::jsonb)',c.store_id,req,array[pg_temp.wana_bill_id('baht')],'baht',expected),null,'Invalid retry');
 perform pg_temp.wana_reject('stale discount revision is rejected',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,1,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht')],'baht',expected),'PT409','Bill changed%');
 expected:=pg_temp.wana_expected(array['baht']);
 perform pg_temp.wana_reject('percentage over 100 is rejected',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,100.01,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht')],'percent',expected),null,'Invalid discount');
 perform pg_temp.wana_reject('negative discount is rejected',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,-1,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht')],'baht',expected),null,'Invalid discount');
 perform pg_temp.wana_reject('fraction of a satang is rejected',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,1.001,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht')],'baht',expected),null,'Invalid discount');
 perform pg_temp.wana_reject('discount above subtotal is rejected',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,100.01,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht')],'baht',expected),null,'Discount exceeds bill total');

 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('percent')],'percent',12.50,pg_temp.wana_expected(array['percent']));
 perform pg_temp.wana_assert('percentage discount calculates correctly',(r->>'discount')::numeric=25 and (r->>'total')::numeric=175);
 r:=public.wana_edit_order_items(c.store_id,pg_temp.wana_bill_id('percent'),gen_random_uuid(),pg_temp.wana_snapshot('percent')->>'revision',jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('percent'),'quantity',3)),'[]');
 perform pg_temp.wana_assert('percentage discount recalculates after changing quantity',(r->>'subtotal')::numeric=600 and (r->>'discount')::numeric=75 and (r->>'total')::numeric=525);
 expected:=pg_temp.wana_expected(array['cent_a','cent_b','cent_c']);
 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('cent_a'),pg_temp.wana_bill_id('cent_b'),pg_temp.wana_bill_id('cent_c')],'percent',50,expected);
 perform pg_temp.wana_assert('group percentage rounds once and allocates exact satang',(r->>'subtotal')::numeric=.03 and (r->>'discount')::numeric=.02 and (select sum(discount) from public.orders where id in(select id from pg_temp.wana_workflow_orders where key in('cent_a','cent_b','cent_c')))=.02 and not exists(select 1 from public.orders where id in(select id from pg_temp.wana_workflow_orders where key in('cent_a','cent_b','cent_c')) and (discount<0 or discount>.01)));
 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('cent_a'),pg_temp.wana_bill_id('cent_b'),pg_temp.wana_bill_id('cent_c')],'baht',.01,pg_temp.wana_expected(array['cent_a','cent_b','cent_c']));
 perform pg_temp.wana_assert('group fixed discount allocates one satang exactly',(r->>'discount')::numeric=.01 and (select sum(discount) from public.orders where id in(select id from pg_temp.wana_workflow_orders where key in('cent_a','cent_b','cent_c')))=.01);
 perform pg_temp.wana_reject('discount cannot combine different tables',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,1,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht'),pg_temp.wana_bill_id('cross_table')],'baht',pg_temp.wana_expected(array['baht','cross_table'])),null,'Bills must be from the same table');

 r:=public.wana_record_split_payment(c.store_id,pg_temp.wana_bill_id('partial'),gen_random_uuid(),jsonb_build_array(jsonb_build_object('method','cash','amount',10,'expected_revision',pg_temp.wana_snapshot('partial')->>'revision')));
 perform pg_temp.wana_assert('partial payment leaves exact balance and blocks edits',(r->>'remaining')::numeric=90 and (pg_temp.wana_snapshot('partial')->>'can_edit')::boolean=false and (select status from public.orders where id=pg_temp.wana_bill_id('partial'))='confirmed');
 perform pg_temp.wana_reject('partially paid bill rejects quantity changes',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('partial'),gen_random_uuid(),pg_temp.wana_snapshot('partial')->>'revision',jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('partial'),'quantity',2)),'[]'),null,'Order has payment%');
 perform pg_temp.wana_reject('partially paid bill rejects discounts',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,1,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('partial')],'baht',pg_temp.wana_expected(array['partial'])),null,'Order has payment%');
 perform pg_temp.wana_reject('pending payment blocks another payment',format('select public.wana_record_split_payment(%L,%L,%L,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('pending'),gen_random_uuid(),jsonb_build_array(jsonb_build_object('method','cash','amount',100))),null,'Pending payment%');
 perform pg_temp.wana_reject('pending payment blocks financial close',format('select public.wana_close_paid_order(%L,%L)',c.store_id,pg_temp.wana_bill_id('pending')),null,'Pending payment%');

 perform set_config('request.jwt.claim.sub',c.staff_auth::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c.staff_auth,'role','authenticated')::text,true);
 before:=pg_temp.wana_snapshot('staff');
 perform pg_temp.wana_assert('cashier can edit but lacks quantity-reduction permission',(before->>'can_edit')::boolean and not (before->>'can_reduce')::boolean);
 r:=public.wana_edit_order_items(c.store_id,pg_temp.wana_bill_id('staff'),gen_random_uuid(),before->>'revision',jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('staff'),'quantity',2)),'[]');
 perform pg_temp.wana_assert('cashier can increase an unpaid quantity',(r->>'subtotal')::numeric=200);
 perform pg_temp.wana_reject('cashier cannot reduce or cancel items',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('staff'),gen_random_uuid(),r->>'revision',jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('staff'),'quantity',1)),'[]'),'42501','Cancellation requires%');
 perform pg_temp.wana_reject('non-owner cannot create a store',format('select public.wana_create_store(%L,%L)','Forbidden fixture',gen_random_uuid()),'42501','Owner permission required');
 perform set_config('request.jwt.claim.sub',c.owner_auth::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',c.owner_auth,'role','authenticated')::text,true);
 r:=public.wana_edit_order_items(c.store_id,pg_temp.wana_bill_id('staff'),gen_random_uuid(),pg_temp.wana_snapshot('staff')->>'revision',jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('staff'),'quantity',1)),'[]');
 perform pg_temp.wana_assert('owner can reduce an unpaid quantity',(r->>'subtotal')::numeric=100);

 additions:=jsonb_build_array(jsonb_build_object('menu_item_id',c.archived_menu_id,'quantity',1,'option_ids','[]'::jsonb,'expected_unit_total',10.01));
 perform pg_temp.wana_reject('archived menu cannot be added to an existing bill',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('archived'),gen_random_uuid(),pg_temp.wana_snapshot('archived')->>'revision','[]',additions),null,'Menu unavailable');
 additions:=jsonb_build_array(jsonb_build_object('menu_item_id',c.menu_id,'quantity',1,'option_ids',jsonb_build_array(c.option_id),'expected_unit_total',9.99));
 perform pg_temp.wana_reject('addition rejects a stale menu price',format('select public.wana_edit_order_items(%L,%L,%L,%L,%L::jsonb,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('archived'),gen_random_uuid(),pg_temp.wana_snapshot('archived')->>'revision','[]',additions),null,'Price changed%');
 perform pg_temp.wana_assert('rejected additions leave the bill unchanged',(pg_temp.wana_snapshot('archived')->>'subtotal')::numeric=100 and jsonb_array_length(pg_temp.wana_snapshot('archived')->'items')=1);

 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('zero_net')],'percent',100,pg_temp.wana_expected(array['zero_net']));
 r:=public.wana_close_paid_order(c.store_id,pg_temp.wana_bill_id('zero_net'));
 perform pg_temp.wana_assert('100 percent discount closes without a fake payment',r->>'status'='completed' and not exists(select 1 from public.payments where order_id=pg_temp.wana_bill_id('zero_net')));
 r:=public.wana_close_paid_order(c.store_id,pg_temp.wana_bill_id('free'));
 perform pg_temp.wana_assert('free nonempty bill can close without payment',r->>'status'='completed' and not exists(select 1 from public.payments where order_id=pg_temp.wana_bill_id('free')));
 perform pg_temp.wana_reject('empty bill cannot close as paid',format('select public.wana_close_paid_order(%L,%L)',c.store_id,pg_temp.wana_bill_id('empty')),null,'Empty order');

 req:=gen_random_uuid();plan:=jsonb_build_array(jsonb_build_object('method','cash','amount',100,'cash_received',150,'expected_revision',pg_temp.wana_snapshot('automatic_close')->>'revision'));
 r:=public.wana_record_split_payment(c.store_id,pg_temp.wana_bill_id('automatic_close'),req,plan);
 perform pg_temp.wana_assert('full payment closes while kitchen production stays queued',r->>'status'='completed' and (select status from public.orders where id=pg_temp.wana_bill_id('automatic_close'))='completed' and (select kitchen_status from public.order_items where id=pg_temp.wana_line_id('automatic_close'))='queued');
 perform pg_temp.wana_assert('cash tender and change are stored correctly',exists(select 1 from public.payments where order_id=pg_temp.wana_bill_id('automatic_close') and amount=100 and cash_received=150 and cash_change=50));
 replay:=public.wana_record_split_payment(c.store_id,pg_temp.wana_bill_id('automatic_close'),req,plan);
 perform pg_temp.wana_assert('payment replay on a closed bill is idempotent',(replay->>'existing')::boolean and (select count(*) from public.payments where order_id=pg_temp.wana_bill_id('automatic_close'))=1);
 perform pg_temp.wana_assert('completed paid bills remain in history without action permissions',exists(select 1 from jsonb_array_elements(public.wana_payment_board(c.store_id)) b where b->>'id'=pg_temp.wana_bill_id('automatic_close')::text and b->>'status'='completed' and b->>'closed_at' is not null and not (b->>'can_close')::boolean and not (b->>'can_discount')::boolean));
 perform pg_temp.wana_assert('completed zero-net bills remain in history without action permissions',exists(select 1 from jsonb_array_elements(public.wana_payment_board(c.store_id)) b where b->>'id'=pg_temp.wana_bill_id('zero_net')::text and b->>'status'='completed' and not (b->>'can_close')::boolean and not (b->>'can_discount')::boolean));

 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('selected_zero')],'percent',100,pg_temp.wana_expected(array['selected_zero']));
 req:=gen_random_uuid();plan:=jsonb_build_array(
  jsonb_build_object('order_id',pg_temp.wana_bill_id('selected_positive'),'lines',jsonb_build_array(jsonb_build_object('method','transfer','amount',40,'expected_revision',pg_temp.wana_snapshot('selected_positive')->>'revision'))),
  jsonb_build_object('order_id',pg_temp.wana_bill_id('selected_zero'),'expected_revision',pg_temp.wana_snapshot('selected_zero')->>'revision','lines','[]'::jsonb));
 r:=public.wana_record_selected_table_payment(c.store_id,c.table_selected,req,plan);
 perform pg_temp.wana_assert('selected group closes positive and zero bills atomically',(r->>'remaining')::numeric=0 and (select count(*) from public.orders where id in(pg_temp.wana_bill_id('selected_positive'),pg_temp.wana_bill_id('selected_zero')) and status='completed')=2 and (select status from public.orders where id=pg_temp.wana_bill_id('selected_other'))='confirmed');
 perform pg_temp.wana_assert('zero member of paid group creates no payment row',not exists(select 1 from public.payments where order_id=pg_temp.wana_bill_id('selected_zero')));
 replay:=public.wana_record_selected_table_payment(c.store_id,c.table_selected,req,plan);
 perform pg_temp.wana_assert('mixed group payment retry is idempotent',(replay->>'existing')::boolean and (select count(*) from public.payments where order_id=pg_temp.wana_bill_id('selected_positive'))=1);

 perform pg_temp.wana_reject('full-table payment rejects an omitted positive bill',format('select public.wana_record_table_payment(%L,%L,%L,%L::jsonb)',c.store_id,c.table_full,gen_random_uuid(),jsonb_build_array(jsonb_build_object('order_id',pg_temp.wana_bill_id('full_zero'),'lines','[]'::jsonb))),null,'Table bill changed');
 perform pg_temp.wana_reject('revision-aware full-table plan rejects an unseen zero-net bill',format('select public.wana_record_table_payment(%L,%L,%L,%L::jsonb)',c.store_id,c.table_full,gen_random_uuid(),jsonb_build_array(jsonb_build_object('order_id',pg_temp.wana_bill_id('full_positive'),'lines',jsonb_build_array(jsonb_build_object('method','cash','amount',25,'expected_revision',pg_temp.wana_snapshot('full_positive')->>'revision'))))),null,'Table bill changed');
 perform pg_temp.wana_assert('rejected full-table plans leave payments and statuses untouched',not exists(select 1 from public.payments p join public.orders o on o.id=p.order_id where o.table_id=c.table_full) and (select count(*) from public.orders where table_id=c.table_full and status='confirmed')=2);
 plan:=jsonb_build_array(
  jsonb_build_object('order_id',pg_temp.wana_bill_id('full_positive'),'lines',jsonb_build_array(jsonb_build_object('method','cash','amount',25,'expected_revision',pg_temp.wana_snapshot('full_positive')->>'revision'))),
  jsonb_build_object('order_id',pg_temp.wana_bill_id('full_zero'),'expected_revision',pg_temp.wana_snapshot('full_zero')->>'revision','lines','[]'::jsonb));
 r:=public.wana_record_table_payment(c.store_id,c.table_full,gen_random_uuid(),plan);
 perform pg_temp.wana_assert('full-table settlement handles a free member',(select count(*) from public.orders where table_id=c.table_full and status='completed')=2);
 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('zero_group_discount')],'percent',100,pg_temp.wana_expected(array['zero_group_discount']));
 plan:=jsonb_build_array(jsonb_build_object('order_id',pg_temp.wana_bill_id('zero_group_free'),'lines','[]'::jsonb),jsonb_build_object('order_id',pg_temp.wana_bill_id('zero_group_discount'),'lines','[]'::jsonb));
 req:=gen_random_uuid();r:=public.wana_record_table_payment(c.store_id,c.table_zeros,req,plan);
 perform pg_temp.wana_assert('all-zero table settles without synthetic payments',(select count(*) from public.orders where table_id=c.table_zeros and status='completed')=2 and not exists(select 1 from public.payments p join public.orders o on o.id=p.order_id where o.table_id=c.table_zeros));
 replay:=public.wana_record_table_payment(c.store_id,c.table_zeros,req,plan);
 perform pg_temp.wana_assert('all-zero group retry is idempotent',(replay->>'existing')::boolean);
 perform pg_temp.wana_reject('completed zero-group cannot be closed again under a new batch',format('select public.wana_record_table_payment(%L,%L,%L,%L::jsonb)',c.store_id,c.table_zeros,gen_random_uuid(),plan),null,'Table bill changed');

 rev:=pg_temp.wana_snapshot('stale_payment')->>'revision';
 r:=public.wana_set_bill_discount(c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('stale_payment')],'baht',10,pg_temp.wana_expected(array['stale_payment']));
 perform pg_temp.wana_reject('stale payment revision blocks an old cash amount',format('select public.wana_record_split_payment(%L,%L,%L,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('stale_payment'),gen_random_uuid(),jsonb_build_array(jsonb_build_object('method','cash','amount',100,'expected_revision',rev))),'PT409','Bill changed%');
 plan:=jsonb_build_array(jsonb_build_object('method','cash','amount',60,'cash_received',100,'expected_revision',pg_temp.wana_snapshot('stale_payment')->>'revision'),jsonb_build_object('method','transfer','amount',30));
 r:=public.wana_record_split_payment(c.store_id,pg_temp.wana_bill_id('stale_payment'),gen_random_uuid(),plan);
 perform pg_temp.wana_assert('cash plus transfer settles the discounted amount',(r->>'total')::numeric=90 and (r->>'paid')::numeric=90 and r->>'status'='completed' and (select sum(amount) from public.payments where order_id=pg_temp.wana_bill_id('stale_payment'))=90);
 perform pg_temp.wana_reject('overpayment is rejected',format('select public.wana_record_split_payment(%L,%L,%L,%L::jsonb)',c.store_id,pg_temp.wana_bill_id('overpayment'),gen_random_uuid(),jsonb_build_array(jsonb_build_object('method','cash','amount',100.01))),null,'Payment exceeds outstanding');
 r:=public.wana_edit_order_items(c.store_id,pg_temp.wana_bill_id('cancel_all'),gen_random_uuid(),pg_temp.wana_snapshot('cancel_all')->>'revision',jsonb_build_array(jsonb_build_object('item_id',pg_temp.wana_line_id('cancel_all'),'quantity',0)),'[]');
 perform pg_temp.wana_assert('removing the final item cancels instead of recording revenue',r->>'status'='cancelled' and (select kitchen_status from public.order_items where id=pg_temp.wana_line_id('cancel_all'))='cancelled' and not exists(select 1 from public.payments where order_id=pg_temp.wana_bill_id('cancel_all')));

 perform pg_temp.wana_reject('unrelated store snapshot is forbidden',format('select public.wana_order_edit_snapshot(%L,%L)',c.foreign_store_id,c.foreign_order_id),'42501','Not authorized');
 perform pg_temp.wana_reject('unrelated store discount is forbidden',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,1,%L::jsonb)',c.foreign_store_id,gen_random_uuid(),array[c.foreign_order_id],'baht','[]'),'42501','Not authorized');
 perform pg_temp.wana_reject('unrelated store payment is forbidden',format('select public.wana_record_split_payment(%L,%L,%L,%L::jsonb)',c.foreign_store_id,c.foreign_order_id,gen_random_uuid(),'[]'),'42501','Not authorized');
 perform pg_temp.wana_reject('foreign order cannot be accessed through an allowed store',format('select public.wana_order_edit_snapshot(%L,%L)',c.store_id,c.foreign_order_id),null,'Order unavailable');
 perform pg_temp.wana_assert('test orders all use explicit negative numbers',not exists(select 1 from public.orders o join pg_temp.wana_workflow_orders f on f.id=o.id where o.order_no>=0));
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
 perform pg_temp.wana_reject('authenticated role without identity cannot discount',format('select public.wana_set_bill_discount(%L,%L,%L::uuid[],%L,1,%L::jsonb)',c.store_id,gen_random_uuid(),array[pg_temp.wana_bill_id('baht')],'baht','[]'),'42501','Not authorized');
end $tests$;

set local role anon;
select pg_temp.wana_reject('anonymous cannot call edit snapshot','select public.wana_order_edit_snapshot(null,null)','42501');
select pg_temp.wana_reject('anonymous cannot edit bills','select public.wana_edit_order_items(null,null,null,null,null,null)','42501');
select pg_temp.wana_reject('anonymous cannot set discounts','select public.wana_set_bill_discount(null,null,null,null,null,null)','42501');
select pg_temp.wana_reject('anonymous cannot create stores','select public.wana_create_store(null,null)','42501');
reset role;
select count(*) as passed_checks,jsonb_agg(check_name order by check_name) as checks from wana_workflow_results;
rollback;
