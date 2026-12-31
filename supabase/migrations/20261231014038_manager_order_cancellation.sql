insert into public.permissions(code,name) values('orders.cancel','ยกเลิกออเดอร์') on conflict(code) do nothing;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code in ('owner','manager') and p.code='orders.cancel' on conflict(role_id,permission_id) do nothing;
create function wana_private.cancel_order(p_store uuid,p_order uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare bill public.orders%rowtype; emp uuid; reason text; prior_items jsonb;
begin
 if auth.uid() is null or not wana_private.has_permission(p_store,'orders.cancel') or not wana_private.has_permission(p_store,'orders.read') then raise exception 'Not authorized' using errcode='42501'; end if;
 emp:=wana_private.employee_id(); reason:=btrim(coalesce(p_reason,''));
 if emp is null or char_length(reason) not between 1 and 300 then raise exception 'Cancellation reason must be 1-300 characters'; end if;
 select * into bill from public.orders where id=p_order and store_id=p_store for update;
 if not found then raise exception 'Order unavailable'; end if;
 if bill.status='cancelled' then return jsonb_build_object('id',p_order,'status','cancelled','existing',true); end if;
 if bill.status not in ('open','confirmed') then raise exception 'Order unavailable'; end if;
 if exists(select 1 from public.payments where store_id=p_store and order_id=p_order and status in ('pending','confirmed')) then raise exception 'Order has payment; refund must be handled first'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.item_name,'quantity',i.quantity,'unit_price',i.unit_price,'status',i.kitchen_status) order by i.id),'[]'::jsonb) into prior_items from public.order_items i where i.store_id=p_store and i.order_id=p_order;
 update public.order_items set kitchen_status='cancelled' where store_id=p_store and order_id=p_order and kitchen_status<>'cancelled';
 update public.orders set status='cancelled',closed_at=now() where store_id=p_store and id=p_order;
 insert into public.audit_events(store_id,employee_id,action,entity_type,entity_id,details) values(p_store,emp,'orders.cancel','order',p_order,jsonb_build_object('reason',reason,'order_no',bill.order_no,'prior_status',bill.status,'items',prior_items));
 return jsonb_build_object('id',p_order,'status','cancelled','existing',false);
end; $$;
revoke all on function wana_private.cancel_order(uuid,uuid,text) from public,anon,authenticated;
grant execute on function wana_private.cancel_order(uuid,uuid,text) to authenticated;
create function public.wana_cancel_order(p_store uuid,p_order uuid,p_reason text) returns jsonb language sql security invoker set search_path to '' as $$ select wana_private.cancel_order(p_store,p_order,p_reason) $$;
revoke all on function public.wana_cancel_order(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wana_cancel_order(uuid,uuid,text) to authenticated;
