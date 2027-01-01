"use strict";
window.createWanaPrint=function({request,getToken}){
 const $=id=>document.getElementById(id),dialog=$("wanaPrintDialog"),area=$("wanaPrintArea");
 const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);return el;};
 const uuid=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
 const cents=value=>{const n=Number(value??0);if(!Number.isFinite(n)||!Number.isSafeInteger(Math.round(n*100)))throw Error("Invalid amount");return Math.round(n*100);};
 const money=n=>(n/100).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท";
 const when=value=>{const date=new Date(value);return Number.isNaN(date.valueOf())?"—":date.toLocaleString("th-TH",{timeZone:"Asia/Bangkok",dateStyle:"short",timeStyle:"short"});};
 const kitchenLabels={pending:"รอส่งครัว",queued:"รอทำ",cooking:"กำลังทำ",ready:"พร้อมเสิร์ฟ",served:"เสิร์ฟแล้ว",cancelled:"ยกเลิก"};
 const methodLabels={cash:"เงินสด",transfer:"เงินโอน",qr:"เงินโอน",card:"บัตร",other:"อื่น ๆ",thai_chuai_thai_customer:"ไทยช่วยไทย — ลูกค้าจ่ายผ่านโครงการ",thai_chuai_thai_support:"ไทยช่วยไทย — ยอดสนับสนุน"};
 let stores=[],version=0,loading=null,current=null,listening=false,direct=null;
 const permission=id=>stores.find(s=>s.id===id&&s.orderRead);
 const status=text=>{$("wanaPrintStatus").textContent=text;};
 function closePreview(closeDialog=true){
  version++;if(loading){loading.controller.abort();clearTimeout(loading.timeout);loading=null;}
  current=null;document.body.classList.remove("wana-print-ready");area.replaceChildren();
  $("wanaPrintNow").disabled=true;$("wanaPrintStation").replaceChildren();$("wanaPrintStationWrap").hidden=true;status("");
  direct?.refresh();
  if(closeDialog&&dialog.open)dialog.close();
 }
 function clear(){
  stores=[];closePreview();
  if(listening){window.removeEventListener("wana:print-order",onPrintEvent);listening=false;}
 }
 function row(label,value,strong=false){
  const el=make("p");el.className="wana-print-row";
  el.append(make(strong?"strong":"span",label),make("span",value));return el;
 }
 function sheet(title){
  const out=make("section");out.className="wana-print-sheet";out.dataset.wanaPrintKind=current.kind;
  const heading=make("h3",current.storeName);heading.className="wana-print-center";
  const sub=make("h4",title);sub.className="wana-print-center";
  out.append(heading,sub,row("บิล #"+current.order.order_no,current.tableName),make("small","เปิดบิล "+when(current.order.created_at)));
  if(current.order.note){const note=make("p","หมายเหตุบิล: "+current.order.note);note.className="wana-print-note";out.append(note);}
  return out;
 }
 function tableFooter(out){
  const named=current.tableName,hasTable=current.order.channel==="dine_in";
  const label=hasTable?(current.order.table_id&&named!=="ทานที่ร้าน"?(named.startsWith("โต๊ะ")?named:"โต๊ะ "+named):"ไม่ระบุหมายเลขโต๊ะ"):named;
  const footer=make("h3",label);footer.className="wana-print-center wana-print-table-footer";out.append(footer);
 }
 function itemBlock(item,kitchen){
  const out=make("article");out.className="wana-print-item";
  out.append(row(item.item_name+" × "+item.quantity,kitchen?kitchenLabels[item.kitchen_status]||item.kitchen_status:money(item.total),true));
  if(!kitchen)out.append(make("small","ราคา/หน่วยรวมตัวเลือก "+money(item.unitTotal)));
  for(const option of item.options){const delta=cents(option.price_delta);out.append(make("small","• "+option.option_name+(!kitchen&&delta?" ("+(delta>0?"+":"")+money(delta)+")":"")));}
  if(item.note){const note=make("p","หมายเหตุ: "+item.note);note.className="wana-print-note";out.append(note);}
  return out;
 }
 function renderKitchen(){
  if(current.order.status==="cancelled"){area.append(make("p","บิลนี้ถูกยกเลิกแล้ว จึงไม่เปิดพิมพ์ใบสั่งครัว"));return;}
  const selected=$("wanaPrintStation").value;
  for(const group of current.groups.filter(g=>!selected||g.key===selected)){
   const out=sheet("ใบรายการครัว · "+group.name);out.dataset.wanaStationName=group.name;
   if(current.newDispatch)out.append(make("small","รายการใหม่ที่เพิ่งส่งครัว"));
   else{const reprint=make("p","ตรวจ / พิมพ์ซ้ำ · ตรวจสอบก่อนทำอาหารซ้ำ");reprint.className="wana-print-note";out.append(reprint);}
   if(group.items.some(i=>i.kitchen_status==="pending")){
    const note=make("p","มีรายการรอส่งครัว — การพิมพ์ใบนี้ไม่ส่งออเดอร์เข้าคิวครัว");note.className="wana-print-note";out.append(note);
   }
   group.items.forEach(i=>out.append(itemBlock(i,true)));
   out.append(make("small","พิมพ์จากสถานะที่บันทึกไว้ ณ "+when(current.preparedAt)));
   tableFooter(out);area.append(out);
  }
  if(!current.groups.length)area.append(make("p","ไม่มีรายการอาหารที่ยังไม่ถูกยกเลิกสำหรับพิมพ์ใบครัว"));
 }
 function renderCustomerQr(out){
  if(!current.paymentRead||current.order.status==="cancelled"||current.remaining<=0)return;
  const box=make("section");box.className="wana-print-qr";
  const cfg=current.promptpay;
  if(!cfg?.enabled||!cfg.recipient_id){
   box.append(make("small",current.qrUnavailable?"โหลด QR รับชำระไม่สำเร็จ กรุณาติดต่อแคชเชียร์":"ยังไม่เปิดใช้งาน QR รับชำระของร้าน กรุณาติดต่อแคชเชียร์"));out.append(box);return;
  }
  try{
   const canvas=make("canvas");canvas.setAttribute("role","img");canvas.setAttribute("aria-label","QR PromptPay ยอดคงเหลือ "+money(current.remaining));
   const payload=window.WanaPromptPay.payload(cfg.recipient_type,cfg.recipient_id,current.remaining);
   window.WanaPromptPay.render(canvas,payload);
   box.append(make("h4","สแกนชำระยอดคงเหลือ"),make("strong",money(current.remaining)),canvas,make("p","บัญชีที่ร้านระบุ: "+cfg.display_name),make("small","PromptPay ลงท้าย "+cfg.recipient_id.slice(-4)),make("small","ตรวจชื่อผู้รับและยอดเงินในแอปธนาคารก่อนโอน"),make("small","พนักงานตรวจสอบเงินเข้าก่อนยืนยันรับชำระ"));
  }catch{
   box.replaceChildren(make("small","สร้าง QR รับชำระไม่สำเร็จ กรุณาติดต่อแคชเชียร์"));
  }
  out.append(box);
 }
 function deliveryBlock(out){
  const d=current.deliveryInfo,section=make("section");section.className="wana-print-summary";section.append(make("h4","ข้อมูลสำหรับพนักงานจัดส่ง"));
  if(!d){section.append(make("p","ไม่มีข้อมูลจัดส่งในใบนี้ กรุณาตรวจในหน้ารับออเดอร์ลูกค้า"));out.append(section);return;}
  if(d.scheduled_delivery_at)section.append(make("p","รอบจัดส่ง: "+new Date(d.scheduled_delivery_at).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",dateStyle:"medium",timeStyle:"short"})+" น."));section.append(make("p","ชื่อลูกค้า: "+(d.customer_name||"ไม่ระบุชื่อ")));if(d.phone)section.append(make("p","โทร: "+d.phone));if(d.address)section.append(make("p","ที่อยู่: "+d.address));
  if(d.lat!==null&&d.lat!==undefined&&d.lng!==null&&d.lng!==undefined&&Number.isFinite(Number(d.lat))&&Number.isFinite(Number(d.lng))){
   const coordinate=Number(d.lat)+","+Number(d.lng);section.append(make("p","พิกัด: "+coordinate));
   try{const q=window.qrcode(0,"M");q.addData("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(coordinate));q.make();const canvas=make("canvas"),scale=4,n=q.getModuleCount();canvas.width=canvas.height=(n+8)*scale;canvas.setAttribute("aria-label","QR พิกัดจัดส่ง");const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="black";for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))ctx.fillRect((j+4)*scale,(i+4)*scale,scale,scale);section.append(make("small","สแกนเพื่อเปิดแผนที่"),canvas)}catch{}
  }
  if(d.note){const n=make("p","หมายเหตุจัดส่ง: "+d.note);n.className="wana-print-note";section.append(n)}out.append(section);
 }
 function renderCustomer(){
  const delivery=current.order.channel==="delivery";
  const out=sheet(delivery?"ใบออเดอร์ลูกค้า / จัดส่ง":current.merged?"บิลรวมตามโต๊ะ / รับชำระเงิน":"ใบรายการอาหาร / รับชำระเงิน");
  out.dataset.wanaPrintKind="customer";
  if(delivery)deliveryBlock(out);
  let state=current.order.status==="cancelled"?"บิลยกเลิก":!current.paymentRead?"ยังไม่ได้ตรวจสอบสถานะการชำระเงิน":current.total===0?"ไม่มียอดค้างชำระ":current.remaining===0?"ชำระครบแล้ว":current.paid>0?"ชำระบางส่วน":"ยังไม่ชำระเงิน";
  const badge=make("p",state);badge.className="wana-print-payment-status";out.append(badge);
  current.items.forEach(i=>out.append(itemBlock(i,false)));
  if(!current.items.length)out.append(make("p","ไม่มีรายการอาหารที่ยังไม่ถูกยกเลิก"));
  const summary=make("div");summary.className="wana-print-summary";
  summary.append(row("รวมรายการ",money(current.subtotal)),row("ส่วนลด",money(current.discount)),row("ยอดสุทธิ",money(current.total),true));
  if(current.paymentRead){
   summary.append(row("ยอดยืนยันชำระ",money(current.paid)),row("รับเงินจริง",money(current.received)),row("คงเหลือ",money(current.remaining),true));
   if(current.awaiting>0)summary.append(row("ยอดสนับสนุนรอรับเงิน",money(current.awaiting)));
   for(const payment of current.payments){
    const label=methodLabels[payment.method]||payment.method;
    summary.append(row(label+(payment.settlement_status==="awaiting_settlement"?" (รอรับเงิน)":""),money(cents(payment.amount))));
    if(payment.method==="cash"&&payment.cash_received!==null&&payment.cash_received!==undefined){
     summary.append(make("small","รับเงินสด "+money(cents(payment.cash_received))+" · เงินทอน "+money(cents(payment.cash_change))));
    }
   }
  }else summary.append(make("p","บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลการชำระเงิน จึงไม่แสดงยอดชำระและยอดคงเหลือ"));
  if(delivery)summary.append(make("small","ยอดในใบนี้เป็นค่าอาหาร ไม่รวมค่าจัดส่งที่ร้านยืนยันแยกต่างหาก"));out.append(summary);renderCustomerQr(out);out.append(make("small","ข้อมูล ณ "+when(current.preparedAt)));tableFooter(out);area.append(out);
 }
 function render(){
  area.replaceChildren();document.body.classList.remove("wana-print-ready");
  if(!current||!permission(current.storeId)||!getToken()){$("wanaPrintNow").disabled=true;direct?.refresh();return;}
  if(current.kind==="kitchen"){renderKitchen();if(current.newDispatch&&current.order.channel==="delivery"&&current.order.status!=="cancelled"&&!$("wanaPrintStation").value)renderCustomer();}else renderCustomer();
  $("wanaPrintNow").disabled=!area.querySelector(".wana-print-sheet");direct?.refresh();
 }
 async function preview({storeId,orderId,orderIds,tableId,kind,itemIds,auto=false}={}){
  closePreview(false);
  const access=permission(storeId),token=getToken();
  const merged=kind==="customer"&&Array.isArray(orderIds)&&orderIds.length>0;
  if(merged&&(!uuid(tableId)||orderIds.length>100||orderIds.some(id=>!uuid(id))||new Set(orderIds).size!==orderIds.length||!orderIds.includes(orderId))){status("ข้อมูลบิลรวมไม่ถูกต้อง");return false;}
  const ids=merged?orderIds:[orderId],orderFilter=merged?"in.("+ids.join(",")+")":"eq."+orderId;
  const newDispatch=kind==="kitchen"&&Array.isArray(itemIds)&&itemIds.length>0;
  if(auto&&(!newDispatch||itemIds.length>1000||itemIds.some(id=>!uuid(id))||new Set(itemIds).size!==itemIds.length)){status("ไม่พบรายการใหม่ที่ยืนยันว่าถูกส่งครัว จึงไม่เปิดพิมพ์อัตโนมัติ");return false;}
  if(!access||!token||!uuid(storeId)||!uuid(orderId)||!["kitchen","customer"].includes(kind)){status("ไม่มีสิทธิ์หรือข้อมูลบิลไม่ถูกต้อง");return false;}
  const v=version,controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);loading={controller,timeout,storeId};
  $("wanaPrintTitle").textContent=kind==="kitchen"?"ตรวจใบรายการครัว":"ตรวจใบรายการลูกค้า";
  if(!dialog.open)dialog.showModal();status("กำลังอ่านข้อมูลบิลที่บันทึกไว้...");
  const read=async(table,params)=>{
   const data=await request("/rest/v1/"+table+"?"+new URLSearchParams({store_id:"eq."+storeId,...params}),{method:"GET",token,signal:controller.signal});
   if(!Array.isArray(data))throw Error("Invalid rows");return data;
  };
  try{
   const paymentRead=kind==="customer"&&!!access.paymentRead;
   const [orders,rawItems,stations,payments]=await Promise.all([
    read("orders",{select:"id,order_no,table_id,channel,status,created_at,note,discount,closed_at",id:orderFilter,limit:merged?"101":"1"}),
    read("order_items",{select:"id,order_id,station_id,item_name,quantity,unit_price,note,kitchen_status,created_at",order_id:orderFilter,order:"created_at.asc,id.asc",limit:"1000"}),
    access.menuRead?read("kitchen_stations",{select:"id,name",limit:"1000"}):[],
    paymentRead?read("payments",{select:"id,order_id,method,amount,status,settlement_status,confirmed_at,cash_received,cash_change",order_id:orderFilter,status:"eq.confirmed",order:"created_at.asc,id.asc",limit:"1000"}):[]
   ]);
   if(v!==version||!getToken()||!permission(storeId))return false;
   if(orders.length!==ids.length||orders.some(o=>!ids.includes(o.id))){const err=Error("Bill changed");err.wanaPrintReason="บิลที่เลือกมีการเปลี่ยนแปลง กรุณาปิดหน้าต่างนี้ แล้วกดโหลดบิลล่าสุดก่อนเลือกพิมพ์ใหม่";throw err;}
   if(rawItems.length>=1000||payments.length>=1000)throw Error("Incomplete order");
   if(merged&&orders.some(o=>o.status==="cancelled")){const err=Error("Cancelled order in selection");err.wanaPrintReason="บิล "+orders.filter(o=>o.status==="cancelled").map(o=>"#"+o.order_no).join(", ")+" ถูกยกเลิกแล้ว กรุณาปิดหน้าต่างนี้ กดโหลดบิลล่าสุดและเลือกบิลใหม่";throw err;}
   if(merged&&orders.some(o=>o.table_id!==tableId||o.channel!=="dine_in")){const err=Error("Invalid table");err.wanaPrintReason="บิลที่เลือกไม่อยู่โต๊ะเดียวกันแล้ว กรุณาปิดหน้าต่างนี้ กดโหลดบิลล่าสุดและเลือกใหม่";throw err;}
   const order=merged?{...orders[0],order_no:orders.map(o=>o.order_no).join(", #"),discount:orders.reduce((sum,o)=>sum+cents(o.discount),0)/100,note:orders.filter(o=>o.note).map(o=>"#"+o.order_no+" "+o.note).join(" · "),status:"open"}:orders[0],requested=newDispatch?new Set(itemIds):null;
   const savedItems=rawItems.filter(i=>i.kitchen_status!=="cancelled"&&(!requested||requested.has(i.id)));
   if(requested&&(savedItems.length!==requested.size||savedItems.some(i=>i.kitchen_status==="pending")))throw Error("รายการใหม่ไม่ตรงกับสถานะที่บันทึกไว้");
   if(savedItems.some(i=>!uuid(i.id)||!ids.includes(i.order_id)))throw Error("Invalid order item");
   const optionReads=[];
   for(let start=0;start<savedItems.length;start+=50){const ids=savedItems.slice(start,start+50).map(i=>i.id);optionReads.push(read("order_item_options",{select:"id,order_item_id,option_name,price_delta",order_item_id:"in.("+ids.join(",")+")",order:"created_at.asc,id.asc",limit:"1000"}));}
   const [optionGroups,tables]=await Promise.all([
    Promise.all(optionReads),order.table_id&&access.tableRead?read("dining_tables",{select:"id,name",id:"eq."+order.table_id,limit:"1"}):[]
   ]);
   if(v!==version||!getToken()||!permission(storeId))return false;
   if(optionGroups.some(rows=>rows.length>=1000))throw Error("Incomplete options");
   const options=optionGroups.flat(),items=savedItems.map(item=>{
    const quantity=Number(item.quantity);if(!Number.isFinite(quantity)||quantity<=0)throw Error("Invalid quantity");
    const modifiers=options.filter(o=>o.order_item_id===item.id),unitTotal=cents(item.unit_price)+modifiers.reduce((sum,o)=>sum+cents(o.price_delta),0),total=Math.round(quantity*unitTotal);
    if(!Number.isSafeInteger(total))throw Error("Invalid line total");return {...item,quantity,options:modifiers,unitTotal,total};
   });
   const subtotal=items.reduce((sum,i)=>sum+i.total,0),discount=merged?orders.reduce((sum,o)=>sum+Math.min(cents(o.discount),items.filter(i=>i.order_id===o.id).reduce((a,i)=>a+i.total,0)),0):cents(order.discount),total=Math.max(subtotal-discount,0);
   if(discount<0||!Number.isSafeInteger(total))throw Error("Invalid total");
   const confirmed=payments.filter(p=>p.status==="confirmed"),paid=confirmed.reduce((sum,p)=>sum+cents(p.amount),0),awaiting=confirmed.filter(p=>p.settlement_status==="awaiting_settlement").reduce((sum,p)=>sum+cents(p.amount),0),received=confirmed.filter(p=>p.settlement_status==="received").reduce((sum,p)=>sum+cents(p.amount),0);
   const byStation=new Map();for(const item of items){const key=item.station_id||"unassigned";if(!byStation.has(key))byStation.set(key,{key,name:stations.find(s=>s.id===item.station_id)?.name||(item.station_id?"จุดผลิต "+item.station_id.slice(0,8):"ยังไม่ระบุจุดผลิต"),items:[]});byStation.get(key).items.push(item);}
   const remaining=merged?orders.reduce((sum,o)=>sum+Math.max(0,items.filter(i=>i.order_id===o.id).reduce((a,i)=>a+i.total,0)-cents(o.discount)-confirmed.filter(p=>p.order_id===o.id).reduce((a,p)=>a+cents(p.amount),0)),0):Math.max(total-paid,0);let promptpay=null,qrUnavailable=false;
   if(paymentRead&&order.status!=="cancelled"&&remaining>0){
    try{promptpay=await request("/rest/v1/rpc/wana_promptpay_settings",{method:"POST",token,body:{p_store:storeId},signal:controller.signal});}
    catch{qrUnavailable=true;}
    if(v!==version||!getToken()||!permission(storeId))return false;
   }
   let deliveryInfo=null;if(order.channel==="delivery"&&!merged&&order.status!=="cancelled"){try{deliveryInfo=await request("/rest/v1/rpc/wana_delivery_details",{method:"POST",token,body:{p_store:storeId,p_order:orderId},signal:controller.signal});}catch{}if(v!==version||!getToken()||!permission(storeId))return false;}
   current={storeId,orderId,kind,merged,newDispatch,order,deliveryInfo,storeName:access.name,tableName:tables[0]?.name||({dine_in:"ทานที่ร้าน",takeaway:"กลับบ้าน",delivery:"จัดส่ง"}[order.channel]||order.channel),items,groups:[...byStation.values()],subtotal,discount,total,paymentRead,payments:confirmed,paid,awaiting,received,remaining,promptpay,qrUnavailable,preparedAt:new Date().toISOString()};
   $("wanaPrintStationWrap").hidden=kind!=="kitchen";
   const select=$("wanaPrintStation");select.replaceChildren();const all=make("option","ทุกจุดผลิต (แยกหน้า)");all.value="";select.append(all);
   for(const group of current.groups){const option=make("option",group.name);option.value=group.key;select.append(option);}
   render();
   status(newDispatch?(order.channel==="delivery"?"ส่งครัวแล้ว · เตรียมใบครัวและใบออเดอร์จัดส่ง"+(!deliveryInfo?" (ไม่พบข้อมูลจัดส่ง กรุณาตรวจในหน้ารับออเดอร์)":""):"ส่งครัวแล้ว · ใบนี้มีเฉพาะรายการใหม่ กดส่ง WANA Print หากแผ่นแชร์ยังไม่เปิด"):"ตรวจรายการก่อนเปิดหน้าพิมพ์ การเปิดหน้าพิมพ์ยังไม่ยืนยันว่ากระดาษออกแล้ว");
   if(auto&&newDispatch)direct?.tryAutoShare?.();
   return true;
  }catch(err){
   if(v===version){current=null;area.replaceChildren();$("wanaPrintNow").disabled=true;status(err?.wanaPrintReason||"โหลดใบพิมพ์ไม่สำเร็จ กรุณาปิดแล้วกดโหลดบิลล่าสุด จากนั้นเปิดพิมพ์ใหม่");direct?.refresh();}
   return false;
  }finally{clearTimeout(timeout);if(v===version)loading=null;}
 }
 function onPrintEvent(event){void preview(event.detail||{});}
 $("wanaPrintClose").onclick=()=>closePreview();
 dialog.addEventListener("cancel",event=>{event.preventDefault();closePreview();});
 $("wanaPrintStation").onchange=render;
 $("wanaPrintNow").onclick=()=>{
  if(!current||!permission(current.storeId)||!getToken()||$("wanaPrintNow").disabled)return;
  document.body.classList.add("wana-print-ready");status("เปิดหน้าพิมพ์ของอุปกรณ์แล้ว กรุณาตรวจใบที่เครื่องพิมพ์ด้วยตนเอง");
  try{window.print();}catch{document.body.classList.remove("wana-print-ready");status("อุปกรณ์นี้เปิดหน้าพิมพ์ไม่ได้ กรุณาตรวจการตั้งค่าการพิมพ์");}
 };
 window.addEventListener("afterprint",()=>{document.body.classList.remove("wana-print-ready");if(current)status("กลับจากหน้าพิมพ์แล้ว ระบบยังไม่ยืนยันผลที่เครื่องพิมพ์");});
 direct=window.WanaPrintConnect?.mount({area,canPrint:()=>!!current&&!!permission(current.storeId)&&!!getToken()&&!$("wanaPrintNow").disabled,report:status})||null;
 function refreshStores(list){
  const activeStore=current?.storeId||loading?.storeId,prior=permission(activeStore);
  stores=(Array.isArray(list)?list:[]).filter(s=>s.orderRead);
  const next=permission(activeStore);
  if(activeStore&&(!next||["paymentRead","menuRead","tableRead"].some(key=>!!prior?.[key]!==!!next?.[key]))){closePreview();return;}
  if(current){current.storeName=next.name;render();}
  if(!listening){window.addEventListener("wana:print-order",onPrintEvent);listening=true;}
 }
 return {open(list){clear();refreshStores(list);},refreshStores,clear,preview};
};
