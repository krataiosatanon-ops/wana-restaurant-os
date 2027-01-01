-- Executes synthetic payment checks inside a rollback-only transaction.
-- Requires administrative test access and an existing owner; never commits a bill or payment.
-- Explicit negative order numbers avoid consuming the production identity sequence.

begin;
do $test$
declare s uuid; emp uuid; auth_id uuid; owner_role uuid; cat uuid; station uuid; menu_id uuid; v_order uuid; old_order uuid; batch uuid:=gen_random_uuid(); old_batch uuid:=gen_random_uuid(); reply jsonb; board jsonb; lines jsonb; rejected boolean; results jsonb:='[]'::jsonb;
begin
 select e.id,e.auth_user_id,es.role_id into strict emp,auth_id,owner_role
 from public.employees e join public.employee_stores es on es.employee_id=e.id join public.roles r on r.id=es.role_id
 where e.active and e.auth_user_id is not null and r.code='owner' limit 1;
 insert into public.stores(name) values('[rollback QA] synthetic cash payment') returning id into s;
 insert into public.employee_stores(employee_id,store_id,role_id) values(emp,s,owner_role);
 insert into public.kitchen_stations(store_id,name) values(s,'Synthetic station') returning id into station;
 insert into public.menu_categories(store_id,name,station_id) values(s,'Synthetic category',station) returning id into cat;
 insert into public.menu_items(store_id,category_id,name,price) values(s,cat,'Synthetic item',200) returning id into menu_id;
 insert into public.orders(store_id,order_no,channel,status,opened_by) overriding system value values(s,-1,'takeaway','open',emp) returning id into v_order;
 insert into public.order_items(store_id,order_id,menu_item_id,station_id,item_name,quantity,unit_price,kitchen_status) values(s,v_order,menu_id,station,'Synthetic item',1,200,'pending');
 perform set_config('request.jwt.claim.sub',auth_id::text,true);
 lines:='[{"method":"cash","amount":"70.00","cash_received":"100.00"},{"method":"transfer","amount":"130.00"}]'::jsonb;
 reply:=public.wana_record_split_payment(s,v_order,batch,lines);
 if (reply->>'paid')::numeric<>200 or (reply->>'remaining')::numeric<>0 then raise exception 'Split amount mismatch'; end if;
 if not exists(select 1 from public.payments p where p.store_id=s and p.order_id=v_order and p.method='cash' and p.amount=70 and p.cash_received=100 and p.cash_change=30) then raise exception 'Cash metadata mismatch'; end if;
 if not exists(select 1 from public.payments p where p.store_id=s and p.order_id=v_order and p.method='transfer' and p.reference is null) then raise exception 'Transfer without reference not saved'; end if;
 results:=results||jsonb_build_array('cash_change_30_on_tender_100_applied_70','split_cash_transfer_200_exact','verified_transfer_reference_optional');
 reply:=public.wana_record_split_payment(s,v_order,batch,lines);
 if reply->>'existing'<>'true' or (select count(*) from public.payments where store_id=s and order_id=v_order)<>2 then raise exception 'Duplicate retry saved'; end if;
 results:=results||jsonb_build_array('identical_retry_does_not_duplicate');
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,batch,jsonb_set(lines,'{0,cash_received}','"110.00"')); exception when raise_exception then if sqlerrm='Invalid retry' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Changed tender replay accepted'; end if;
 results:=results||jsonb_build_array('changed_tender_retry_rejected');
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),'[{"method":"cash","amount":"70.00","cash_received":"60.00"}]'); exception when raise_exception then if sqlerrm='Cash received is insufficient' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Insufficient cash accepted'; end if;
 results:=results||jsonb_build_array('insufficient_cash_rejected');
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),'[{"method":"cash","amount":"1","cash_received":"1.001"}]'); exception when raise_exception then if sqlerrm='Invalid cash received' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Extra cash precision accepted'; end if;
 results:=results||jsonb_build_array('cash_precision_checked');
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),'[{"method":"transfer","amount":"1","cash_received":"1"}]'); exception when raise_exception then if sqlerrm='Invalid cash received' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Noncash tender accepted'; end if;
 results:=results||jsonb_build_array('noncash_tender_rejected');
 for lines in select value from jsonb_array_elements('[[{"method":"card","amount":"1","reference":"qa"}],[{"method":"other","amount":"1","reference":"qa"}]]'::jsonb) loop
  rejected:=false;
  begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),lines); exception when raise_exception then if sqlerrm='Payment method not supported' then rejected:=true; else raise; end if; end;
  if not rejected then raise exception 'Unsupported method accepted'; end if;
 end loop;
 results:=results||jsonb_build_array('new_card_and_other_rejected');
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),'[{"method":"thai_chuai_thai_support","amount":"1"}]'); exception when raise_exception then if sqlerrm='Invalid amount or missing reference' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Programme missing reference accepted'; end if;
 results:=results||jsonb_build_array('programme_reference_still_required');
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),'[{"method":"cash","amount":"1"}]'); exception when raise_exception then if sqlerrm='Order unavailable' then rejected:=true; else raise; end if; end;
 if not rejected then raise exception 'Completed order accepted a new payment'; end if;
 results:=results||jsonb_build_array('completed_order_rejects_new_payment');
 board:=public.wana_payment_board(s)->0;
 if (board->>'paid')::numeric<>200 or (board->>'remaining')::numeric<>0 or (board->>'can_close')::boolean is distinct from false or board->>'status'<>'completed' or not exists(select 1 from jsonb_array_elements(board->'payments') p where p->>'method'='cash' and (p->>'cash_change')::numeric=30) then raise exception 'Board summary mismatch'; end if;
 results:=results||jsonb_build_array('board_history_and_auto_close_before_cooking');
 insert into public.orders(store_id,order_no,channel,status,opened_by) overriding system value values(s,-2,'takeaway','open',emp) returning id into old_order;
 insert into public.order_items(store_id,order_id,menu_item_id,station_id,item_name,quantity,unit_price,kitchen_status) values(s,old_order,menu_id,station,'Synthetic legacy item',1,200,'pending');
 insert into public.payments(store_id,order_id,method,amount,status,confirmed_by,confirmed_at,reference,batch_id,batch_line) values(s,old_order,'card',20,'confirmed',emp,now(),'synthetic legacy',old_batch,1);
 reply:=public.wana_record_split_payment(s,old_order,old_batch,'[{"method":"card","amount":"20","reference":"synthetic legacy"}]');
 if reply->>'existing'<>'true' then raise exception 'Historical retry rejected'; end if;
 results:=results||jsonb_build_array('historical_card_retry_preserved');
 perform set_config('request.jwt.claim.sub','',true);
 rejected:=false;
 begin perform public.wana_record_split_payment(s,v_order,gen_random_uuid(),'[{"method":"cash","amount":"1"}]'); exception when insufficient_privilege then rejected:=true; end;
 if not rejected then raise exception 'Unauthenticated payment accepted'; end if;
 results:=results||jsonb_build_array('unauthenticated_payment_rejected');
 perform set_config('wana.qa.payment_results',results::text,true);
end;
$test$;
select current_setting('wana.qa.payment_results')::jsonb as checks;
rollback;

