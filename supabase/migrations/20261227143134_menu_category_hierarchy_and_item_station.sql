-- WANA: two category levels and per-item production routing.
-- Retains existing menu/category IDs and all existing permission policies.
create temporary table wana_menu_before_category_change on commit drop as
select id,store_id,category_id,name,price,active,description,image_url from public.menu_items;
create temporary table wana_category_routing_before on commit drop as
select id,store_id,station_id from public.menu_categories;

alter table public.menu_categories add column parent_id uuid;
alter table public.menu_categories
  add constraint menu_categories_parent_same_store_fkey foreign key (store_id,parent_id)
  references public.menu_categories(store_id,id) on delete restrict,
  add constraint menu_categories_not_own_parent check (parent_id is null or parent_id<>id);
create index menu_categories_parent_idx on public.menu_categories(store_id,parent_id);
create unique index menu_categories_root_name_key
  on public.menu_categories(store_id,lower(btrim(name))) where parent_id is null;
create unique index menu_categories_child_name_key
  on public.menu_categories(store_id,parent_id,lower(btrim(name))) where parent_id is not null;

alter table public.menu_items add column station_id uuid;
alter table public.menu_items add constraint menu_items_station_same_store_fkey
  foreign key (store_id,station_id) references public.kitchen_stations(store_id,id);
create index menu_items_station_idx on public.menu_items(store_id,station_id);

create or replace function wana_private.validate_menu_category_parent()
returns trigger
language plpgsql
security invoker
set search_path=''
as $guard$
declare parent_parent uuid;
begin
  if TG_OP='UPDATE' and new.store_id is distinct from old.store_id then
    raise exception 'Category cannot move between stores' using errcode='23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.store_id::text,41));
  if new.parent_id is not null then
    if new.parent_id=new.id then
      raise exception 'Category cannot be its own parent' using errcode='23514';
    end if;
    select c.parent_id into parent_parent
      from public.menu_categories c
      where c.id=new.parent_id and c.store_id=new.store_id
      for key share;
    if not found then
      raise exception 'Parent category must be in the same store' using errcode='23503';
    end if;
    if parent_parent is not null then
      raise exception 'Only two category levels are allowed' using errcode='23514';
    end if;
    if exists(select 1 from public.menu_categories c where c.store_id=new.store_id and c.parent_id=new.id) then
      raise exception 'A category with children must remain a main category' using errcode='23514';
    end if;
  end if;
  return new;
end;
$guard$;
revoke all on function wana_private.validate_menu_category_parent() from public;
create trigger wana_category_parent_check
before insert or update of parent_id,store_id on public.menu_categories
for each row execute function wana_private.validate_menu_category_parent();

CREATE OR REPLACE FUNCTION wana_private.create_counter_order(p_store uuid, p_request uuid, p_table uuid, p_channel text, p_lines jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare emp uuid; existing public.orders%rowtype; n bigint; ln jsonb; item record; grp record; o record; ids uuid[]; qty integer; note text; picked integer; line_id uuid; amount numeric; total numeric:=0;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'orders.write') or not wana_private.has_permission(p_store,'orders.read') or not wana_private.has_permission(p_store,'menu.read') or not wana_private.has_permission(p_store,'tables.read') then raise exception 'Not authorized' using errcode='42501'; end if;
 emp:=wana_private.employee_id();
 if emp is null or p_request is null or p_channel is null or p_channel not in ('dine_in','takeaway') then raise exception 'Invalid order'; end if;
 if p_lines is null or jsonb_typeof(p_lines)<>'array' then raise exception 'Invalid items'; end if;
 if jsonb_array_length(p_lines) not between 1 and 100 or octet_length(p_lines::text)>100000 then raise exception 'Invalid items'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_store::text,0));
 select * into existing from public.orders where id=p_request;
 if found then
  if existing.store_id<>p_store or existing.opened_by is distinct from emp then raise exception 'Invalid request'; end if;
  select coalesce(sum(i.quantity*(i.unit_price+coalesce((select sum(op.price_delta) from public.order_item_options op where op.order_item_id=i.id and op.store_id=p_store),0))),0) into total from public.order_items i where i.order_id=existing.id and i.store_id=p_store;
  return jsonb_build_object('id',existing.id,'order_no',existing.order_no,'total',total,'existing',true);
 end if;
 if p_channel='dine_in' then
  if p_table is null or not exists(select 1 from public.dining_tables t where t.id=p_table and t.store_id=p_store and t.active) then raise exception 'Invalid table'; end if;
 elsif p_table is not null then raise exception 'Takeaway must not have a table'; end if;
 insert into public.orders(id,store_id,table_id,channel,status,opened_by) values(p_request,p_store,p_table,p_channel,'open',emp) returning order_no into n;
 for ln in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(ln)<>'object' or coalesce(ln->>'quantity','') !~ '^[0-9]{1,3}$' or jsonb_typeof(ln->'option_ids') is distinct from 'array' or jsonb_array_length(ln->'option_ids')>100 then raise exception 'Invalid line'; end if;
  qty:=(ln->>'quantity')::integer;
  note:=nullif(btrim(coalesce(ln->>'note','')),'');
  if qty not between 1 and 99 or length(coalesce(note,''))>300 then raise exception 'Invalid quantity or note'; end if;
  select m.id,m.name,m.price,coalesce(m.station_id,c.station_id) as station_id into item from public.menu_items m join public.menu_categories c on c.id=m.category_id and c.store_id=m.store_id left join public.menu_categories parent on parent.id=c.parent_id and parent.store_id=c.store_id where m.id=(ln->>'menu_item_id')::uuid and m.store_id=p_store and m.active and c.active and (c.parent_id is null or (parent.id is not null and parent.active));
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
  if amount<0 or ln->>'expected_unit_total' is null or (ln->>'expected_unit_total')::numeric is distinct from amount then raise exception 'Price changed; reload menu'; end if;
  insert into public.order_items(store_id,order_id,menu_item_id,station_id,item_name,quantity,unit_price,note,kitchen_status) values(p_store,p_request,item.id,item.station_id,item.name,qty,item.price,note,'pending') returning id into line_id;
  insert into public.order_item_options(store_id,order_item_id,option_id,option_name,price_delta) select p_store,line_id,id,name,price_delta from public.menu_options where store_id=p_store and id=any(ids);
  total:=total+qty*amount;
 end loop;
 return jsonb_build_object('id',p_request,'order_no',n,'total',total,'existing',false);
end; $function$;


-- Initialize the known WANA menu, resolving the store by its existing name.
do $grouping$
declare v_store uuid; v_main uuid; grouping record; child_name text; child_position integer;
begin
  select id into strict v_store from public.stores where name='WANA Cafe & Farm';
  for grouping in select * from (values
    ('อาหาร'::text,10,array['อาหารจานเดียว','เส้นและยำ','สเต๊ก','สลัด','ของทานเล่น']::text[]),
    ('เครื่องดื่ม'::text,30,array['กาแฟ','นมและชา','โซดา','สมูทตี้']::text[]),
    ('ขนมและของหวาน'::text,40,array['ขนมปังปิ้ง','บิงซู']::text[])
  ) as groups(main_name,position,children)
  loop
    select id into v_main from public.menu_categories where store_id=v_store and parent_id is null and name=grouping.main_name;
    if v_main is null then
      insert into public.menu_categories(store_id,name,sort_order) values(v_store,grouping.main_name,grouping.position) returning id into v_main;
    else
      update public.menu_categories set sort_order=grouping.position where id=v_main and store_id=v_store;
    end if;
    child_position:=0;
    foreach child_name in array grouping.children loop
      child_position:=child_position+10;
      update public.menu_categories set parent_id=v_main,sort_order=child_position
        where store_id=v_store and name=child_name and id<>v_main;
    end loop;
  end loop;
  update public.menu_categories set sort_order=20 where store_id=v_store and parent_id is null and name='พิซซ่า';
  update public.menu_categories set sort_order=50 where store_id=v_store and parent_id is null and name='ตัวเลือกเพิ่มเติม';
  update public.menu_categories set active=false where store_id=v_store and name='[ทดสอบ] สินค้าทดสอบระบบ';
  if exists (
    (select id,store_id,category_id,name,price,active,description,image_url from public.menu_items
     except select * from pg_temp.wana_menu_before_category_change)
    union all
    (select * from pg_temp.wana_menu_before_category_change
     except select id,store_id,category_id,name,price,active,description,image_url from public.menu_items)
  ) then raise exception 'Menu preservation check failed'; end if;
  if exists (
    select 1 from pg_temp.wana_category_routing_before old
    left join public.menu_categories c on c.id=old.id and c.store_id=old.store_id
    where c.id is null or c.station_id is distinct from old.station_id
  ) then raise exception 'Category routing preservation check failed'; end if;
end;
$grouping$;
notify pgrst, 'reload schema';

