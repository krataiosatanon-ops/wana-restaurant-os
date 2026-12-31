"use strict";
window.createWanaKitchen=function({request,getToken}){
 const root=document.getElementById("kitchenPanel");
 root.innerHTML=`<hr><h2>ส่งครัวและหน้าจอครัว</h2>
 <p class="note">ข้อมูลจริง · แยกจุดผลิต · ยังไม่ตัดสต๊อกหรือรับเงิน</p>
 <div class="menu-layout"><div><label for="kdsStore">ร้าน / สาขา</label><select id="kdsStore"></select></div><div id="kdsStationWrap"><label for="kdsStation">จุดผลิต</label><select id="kdsStation"></select></div></div>
 <p id="kdsStatus" role="status" aria-live="polite"></p><button id="kdsReload" type="button">โหลดคิวใหม่</button>
 <section id="kdsDispatch" hidden><h3>บิลรอส่งเข้าครัว</h3><div id="kdsPending" class="menu-layout"></div></section>
 <section id="kdsKitchen" hidden><h3>คิวอาหารตามจุดผลิต</h3><label class="menu-check"><input id="kdsShowServed" type="checkbox">แสดงรายการเสิร์ฟแล้ว</label><p id="kdsCounts"></p><div id="kdsBoard" class="menu-layout"></div></section>`;
 const $=id=>document.getElementById(id),make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const button=(text,fn)=>{const b=make("button",text);b.type="button";b.onclick=fn;return b;};
 let stores=[],store="",items=[],stations=[],version=0,busy=false,loaded=false,timer=null;
 const allowed=()=>stores.find(s=>s.id===store);
 const status=t=>$("kdsStatus").textContent=t;
 const names={pending:"รอส่งครัว",queued:"รอทำ",cooking:"กำลังทำ",ready:"พร้อมเสิร์ฟ",served:"เสิร์ฟแล้ว"};
 const next={queued:"cooking",cooking:"ready",ready:"served"};
 const actions={queued:"เริ่มทำ",cooking:"พร้อมเสิร์ฟ",ready:"เสิร์ฟแล้ว"};
 function fill(el,rows,placeholder){const prev=el.value;el.replaceChildren();if(placeholder!==undefined){const op=make("option",placeholder);op.value="";el.append(op);}for(const row of rows){const op=make("option",row.name);op.value=row.id;el.append(op);}if(rows.some(r=>r.id===prev))el.value=prev;}
 function sync(){
  const a=allowed();$("kdsStore").disabled=busy;$("kdsReload").disabled=busy;
  $("kdsDispatch").hidden=!a?.dispatch;$("kdsKitchen").hidden=!a?.read;$("kdsStationWrap").hidden=!a?.read;
  for(const el of root.querySelectorAll("#kdsPending button,#kdsBoard button"))el.disabled=busy||!loaded;
 }
 function line(i){
  const el=make("div");el.className="menu-card";el.append(make("strong",i.name+" × "+i.quantity));
  if(i.options?.length)el.append(make("p",i.options.join(" / ")));
  if(i.note){const note=make("p","หมายเหตุ: "+i.note);note.className="note";el.append(note);}
  return el;
 }
 function orderLabel(i){return "#"+i.order_no+" · "+(i.channel==="takeaway"?"กลับบ้าน":i.channel==="delivery"?"จัดส่ง":i.table_name||i.channel);}
 function printOrder(orderId){
  if(busy||!loaded||!getToken()||!allowed()?.orderRead)return;
  window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId,kind:"kitchen"}}));
 }
 function render(){
  const pending=$("kdsPending"),board=$("kdsBoard");pending.replaceChildren();board.replaceChildren();
  const a=allowed(), station=$("kdsStation").value;
  if(a?.dispatch){
   const byOrder=new Map();for(const i of items.filter(i=>i.status==="pending")){if(!byOrder.has(i.order_id))byOrder.set(i.order_id,[]);byOrder.get(i.order_id).push(i);}
   if(!byOrder.size)pending.append(make("p","ไม่มีบิลรอส่งครัว"));
   for(const [id,rows] of byOrder){const el=make("article");el.className="menu-card";el.append(make("h3",orderLabel(rows[0])));for(const i of rows){const l=line(i);l.append(make("small",stations.find(s=>s.id===i.station_id)?.name||"ยังไม่กำหนดจุดผลิต"));el.append(l);}el.append(button("ส่งเข้าครัว",()=>{if(confirm("ยืนยันส่ง "+orderLabel(rows[0])+" เข้าครัว?"))void mutate("wana_dispatch_order",{p_store:store,p_order:id});}));if(a.orderRead)el.append(button("ดู / พิมพ์ซ้ำใบครัว",()=>printOrder(id)));pending.append(el);}
  }
  if(a?.read){
   const filtered=items.filter(i=>i.status!=="pending"&&(!station||i.station_id===station));
   $("kdsCounts").textContent=["queued","cooking","ready","served"].map(s=>names[s]+" "+filtered.filter(i=>i.status===s).length+" รายการ").join(" · ");
   const visible=filtered.filter(i=>i.status!=="served"||$("kdsShowServed").checked);
   const ids=[...new Set(visible.map(i=>i.station_id))];
   if(!ids.length)board.append(make("p","ไม่มีคิวอาหารในจุดผลิตนี้"));
   for(const id of ids){
    const el=make("article");el.className="menu-card";
    el.append(make("h3",stations.find(s=>s.id===id)?.name||"ไม่พบจุดผลิต"));
    if(a.orderRead){const printOrders=new Map();for(const item of visible.filter(i=>i.station_id===id))if(!printOrders.has(item.order_id))printOrders.set(item.order_id,item);for(const [orderId,item] of printOrders)el.append(button("ดู / พิมพ์ซ้ำใบครัว #"+item.order_no,()=>printOrder(orderId)));}
    for(const s of ["queued","cooking","ready","served"]){const rows=visible.filter(i=>i.station_id===id&&i.status===s);if(!rows.length)continue;el.append(make("h4",names[s]+" ("+rows.length+")"));
     for(const i of rows){const card=line(i);card.prepend(make("small",orderLabel(i)+" · "+new Date(i.created_at).toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"})));if(a.write&&next[i.status])card.append(button(actions[i.status],()=>void mutate("wana_advance_kitchen_item",{p_store:store,p_item:i.id,p_expected:i.status,p_next:next[i.status]})));el.append(card);}
    }
    board.append(el);
   }
  }else $("kdsCounts").textContent="";
  sync();
 }
 async function rpc(name,body){const token=getToken();if(!token)throw Error("No session");return request("/rest/v1/rpc/"+name,{method:"POST",token,body,signal:AbortSignal.timeout(15000)});}
 async function load(quiet=false){
  if(busy||!store||!getToken())return;const v=++version;busy=true;sync();if(!quiet)status("กำลังโหลดคิว...");
  try{const r=await rpc("wana_kitchen_board",{p_store:store});if(v!==version||!getToken())return;if(!Array.isArray(r?.items)||!Array.isArray(r?.stations))throw Error();items=r.items;stations=r.stations;loaded=true;fill($("kdsStation"),stations,"ทุกจุดผลิต");render();status("อัปเดตล่าสุด "+new Date().toLocaleTimeString("th-TH")+" · โหลดอัตโนมัติทุก 10 วินาทีขณะเปิดหน้า");}
  catch{if(v===version){loaded=false;items=[];stations=[];fill($("kdsStation"),[],"ทุกจุดผลิต");render();status("โหลดคิวไม่สำเร็จ กรุณาลองใหม่");}}
  finally{if(v===version){busy=false;sync();}}
 }
 async function mutate(name,body){
  if(busy||!loaded||!getToken())return;
  const v=version;busy=true;sync();status("กำลังบันทึก...");
  try{
   const result=await rpc(name,body);
   if(v!==version||!getToken())return;
   const dispatch=name==="wana_dispatch_order";
   const ids=dispatch?(window.WanaPrintConnect?.dispatchItemIds?.(result,body.p_order)??null):null;
   if(dispatch&&ids?.length&&allowed()?.orderRead&&window.WanaPrintConnect?.autoPrintEnabled?.())window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:body.p_store,orderId:body.p_order,kind:"kitchen",itemIds:ids,auto:true}}));
   busy=false;await load();
   if(version!==v+1||!getToken()||store!==body.p_store)return;
   if(!dispatch){if(loaded)status("อัปเดตสถานะอาหารแล้ว");return;}
   if(ids===null){status("ส่งครัวแล้วแต่ยังยืนยันรายการใหม่ไม่ได้ กรุณาตรวจคิวก่อนพิมพ์");return;}
   status(ids.length?"ส่งออเดอร์เข้าครัวแล้ว "+ids.length+" รายการ":"ไม่มีรายการใหม่ที่ต้องส่งครัว");
  }
  catch{if(v===version){busy=false;await load();if(version===v+1)status("ยังยืนยันการเปลี่ยนสถานะไม่ได้ ตรวจสอบคิวล่าสุดก่อนทำซ้ำ");}}
  finally{if(v===version){busy=false;sync();}}
 }
 $("kdsStore").onchange=()=>{if(!busy){store=$("kdsStore").value;items=[];stations=[];loaded=false;fill($("kdsStation"),[],"ทุกจุดผลิต");render();void load();}};
 $("kdsStation").onchange=render;$("kdsShowServed").onchange=render;$("kdsReload").onclick=()=>void load();
 function clear(){version++;clearInterval(timer);timer=null;busy=false;loaded=false;stores=[];store="";items=[];stations=[];$("kdsStore").replaceChildren();$("kdsStation").replaceChildren();$("kdsPending").replaceChildren();$("kdsBoard").replaceChildren();$("kdsCounts").textContent="";$("kdsShowServed").checked=false;status("");root.hidden=true;}
 return {open(list){clear();stores=list.filter(s=>s.dispatch||s.read);fill($("kdsStore"),stores);store=stores[0]?.id||"";root.hidden=!store;if(store){void load();timer=setInterval(()=>{if(!document.hidden)void load(true);},10000);}},clear};
};
