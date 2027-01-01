"use strict";
window.createWanaQrOrders=({request,getToken})=>{
 const $=id=>document.getElementById(id),panel=$("customerOrderPanel"),el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n},money=n=>Number(n).toLocaleString("th-TH")+" บาท";
 let issue=null,stores=[],store="",reading=false,working=false,version=0,readSeq=0,timer,board={tables:[],requests:[]},loaded=false,selected=null,calendarDate="",draftRounds=null;
 panel.innerHTML=`<div class="bar"><button type="button" id="qrBackHome">← กลับเมนูหลัก</button><button type="button" id="qrBackSale">ขายหน้าร้าน</button></div>
 <h2>QR โต๊ะ / ออเดอร์ลูกค้า</h2>
 <div id="qrTabs" class="wana-subtabs" role="tablist" aria-label="QR โต๊ะและออเดอร์ลูกค้า">
 <button id="qrOrdersTab" type="button" role="tab" aria-controls="qrOrdersPanel" aria-selected="true" data-qr-tab="orders">ออเดอร์ลูกค้า</button>
 <button id="qrTablesTab" type="button" role="tab" aria-controls="qrTablesPanel" aria-selected="false" tabindex="-1" data-qr-tab="tables">QR โต๊ะ</button>
 <button id="qrDeliveryTab" type="button" role="tab" aria-controls="qrDeliveryPanel" aria-selected="false" tabindex="-1" data-qr-tab="delivery">รอบจัดส่งรายวัน</button>
 </div>
 <div class="bar"><select id="qrStore" aria-label="สาขา"></select><button id="qrReload" type="button">รีเฟรช</button></div><p id="qrStatus" role="status" aria-live="polite"></p>
 <section id="qrOrdersPanel" class="wana-subtab-panel" role="tabpanel" aria-labelledby="qrOrdersTab">
 <div id="qrOutcome" class="qr-card" hidden aria-live="polite"></div><h3 id="qrQueueTitle">ออเดอร์รอยืนยัน</h3><div id="qrRequests"></div>
 <h3>ออเดอร์จัดส่งที่รับแล้ว (24 ชม.)</h3><div id="deliveryHistory"></div></section>
 <section id="qrTablesPanel" class="wana-subtab-panel" role="tabpanel" aria-labelledby="qrTablesTab" hidden><h3>ลิงก์และ QR ประจำโต๊ะ</h3><div id="qrTables"></div></section>
 <section id="qrDeliveryPanel" class="wana-subtab-panel" role="tabpanel" aria-labelledby="qrDeliveryTab" hidden><div id="deliveryCalendar"></div><h3>ลิงก์สั่งจัดส่ง</h3><div id="deliveryLinkCard"></div></section>
 <dialog id="qrDialog"><div id="qrCard"><h2 id="qrTitle"></h2><canvas id="qrCanvas"></canvas><p>สแกนเพื่อสั่งอาหาร</p></div><input id="qrLink" readonly aria-label="ลิงก์สั่งอาหาร"><div class="bar"><button type="button" id="qrCopy">คัดลอกลิงก์</button><button type="button" id="qrDownload">บันทึกภาพ QR</button><button type="button" id="qrClose">ปิด</button></div></dialog>`;
 let qrTab="orders";
 const qrTabs=[...$("qrTabs").querySelectorAll("[data-qr-tab]")];
 function showQrTab(key,focus=false){
  const selectedTab=qrTabs.find(b=>b.dataset.qrTab===key);if(!selectedTab||working)return;
  qrTab=key;for(const b of qrTabs){const active=b===selectedTab;b.setAttribute("aria-selected",String(active));b.tabIndex=active?0:-1;$(b.getAttribute("aria-controls")).hidden=!active;}if(focus)selectedTab.focus();
 }
 for(const b of qrTabs){b.onclick=()=>showQrTab(b.dataset.qrTab);b.addEventListener("keydown",e=>{if(working||!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();const at=qrTabs.indexOf(b),next=e.key==="Home"?0:e.key==="End"?qrTabs.length-1:(at+(e.key==="ArrowRight"?1:-1)+qrTabs.length)%qrTabs.length;showQrTab(qrTabs[next].dataset.qrTab,true);});}
 showQrTab(qrTab);
 const status=t=>$("qrStatus").textContent=t;
 const roundText=at=>at?new Date(at).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",weekday:"short",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})+" น.":"ยังไม่มีรอบ";
 const plusDay=(day,n)=>{const d=new Date(day+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 const dayLabel=day=>new Date(day+"T00:00:00Z").toLocaleDateString("th-TH",{timeZone:"UTC",weekday:"short",day:"numeric",month:"short"});
 const call=(name,p)=>request("/rest/v1/rpc/"+name,{method:"POST",token:getToken(),body:p,signal:AbortSignal.timeout(18000)});
 const btn=(t,fn,disabled=false,cls="")=>{const b=el("button",t);b.type="button";b.onclick=fn;b.disabled=disabled;if(cls)b.className=cls;return b};
 const link=(t,delivery=false)=>{const u=new URL(delivery?"./customer-delivery.html":"./customer-table.html",location.href);u.hash="qr="+t;return u.href};
 function showQR(t){if(!t.token)return;const isDelivery=t.channel==="delivery";$("qrTitle").textContent=isDelivery?"WANA · สั่งจัดส่ง":"WANA · โต๊ะ "+t.name;$("qrLink").value=link(t.token,isDelivery);const c=$("qrCanvas");try{const q=window.qrcode(0,"M");q.addData(link(t.token,isDelivery));q.make();const n=q.getModuleCount(),scale=6;c.width=c.height=(n+8)*scale;const ctx=c.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle="#172d24";for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(q.isDark(r,col))ctx.fillRect((col+4)*scale,(r+4)*scale,scale,scale);c.hidden=false;$("qrDownload").disabled=false}catch{c.hidden=true;$("qrDownload").disabled=true;status("สร้างภาพ QR ไม่ได้ แต่คัดลอกลิงก์ได้")}if(!$("qrDialog").open)$("qrDialog").showModal()}
 $("qrCopy").onclick=async()=>{try{await navigator.clipboard.writeText($("qrLink").value);status("คัดลอกลิงก์แล้ว")}catch{$("qrLink").select();status("เลือกลิงก์แล้ว กรุณาคัดลอก")}};
 $("qrDownload").onclick=()=>{const a=el("a");a.href=$("qrCanvas").toDataURL("image/png");a.download="WANA-table-QR.png";a.click()};$("qrClose").onclick=()=>$("qrDialog").close();
 function choose(type,id,action){if(working)return;selected={type,id,action};render()}
 function cancelChoice(){selected=null;render()}
 function contact(card,x){if(x.scheduled_delivery_at)card.append(el("strong","รอบส่ง: "+roundText(x.scheduled_delivery_at)));card.append(el("p","ชื่อลูกค้า: "+(x.customer_name||"ไม่ระบุชื่อ")));if(x.phone)card.append(el("p","โทร: "+x.phone));if(x.address)card.append(el("p","ที่อยู่: "+x.address));if(x.lat!==null&&x.lat!==undefined&&x.lng!==null&&x.lng!==undefined&&Number.isFinite(Number(x.lat))&&Number.isFinite(Number(x.lng))){const pos=Number(x.lat)+","+Number(x.lng),map=el("a","เปิดแผนที่");map.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(pos);map.target="_blank";map.rel="noopener noreferrer";card.append(el("p","พิกัด: "+pos),map)}if(x.note)card.append(el("p","หมายเหตุจัดส่ง: "+x.note));}

 function renderCalendar(d){
  const box=el("article");box.className="qr-card";box.append(el("h4","ตั้งรอบจัดส่งรายวัน"),el("p","รอบปกติ ปิดรับ 13:00 น. ส่ง 14:00 น. ออเดอร์หลังเวลาตัดรอบจะเข้ารอบเปิดถัดไป"));
  const max=plusDay(d.local_today,60);if(!calendarDate||calendarDate<d.local_today||calendarDate>max){calendarDate=d.local_today;draftRounds=null}
  const byDay=day=>d.day_overrides?.[day]??d.default_rounds??[{cutoff:"13:00",dispatch:"14:00"}];
  const quick=el("div");quick.className="bar";for(let n=0;n<7;n++){const day=plusDay(d.local_today,n),rs=byDay(day);const b=btn(dayLabel(day)+" · "+(rs.length?rs.length+" รอบ":"ปิด"),()=>{calendarDate=day;draftRounds=null;render()},working);b.setAttribute("aria-pressed",String(day===calendarDate));if(day===calendarDate)b.style.outline="2px solid #637f62";quick.append(b)}box.append(quick);
  const date=el("input");date.type="date";date.min=d.local_today;date.max=max;date.value=calendarDate;date.disabled=working;date.setAttribute("aria-label","เลือกวันที่จัดส่ง");date.onchange=()=>{if(!date.value||date.value<d.local_today||date.value>max)return;calendarDate=date.value;draftRounds=null;render()};box.append(date);
  if(!draftRounds)draftRounds=byDay(calendarDate).map(r=>({...r}));
  box.append(el("p",dayLabel(calendarDate)+" • "+(draftRounds.length?"เปิดจัดส่ง "+draftRounds.length+" รอบ":"ปิดจัดส่งวันนี้")));
  const tools=el("div");tools.className="bar";tools.append(btn("ใช้รอบปกติ",()=>{draftRounds=(d.default_rounds||[{cutoff:"13:00",dispatch:"14:00"}]).map(r=>({...r}));render()},working),btn("ปิดวันนี้",()=>{draftRounds=[];render()},working||draftRounds.length===0,"wana-danger"),btn("+ เพิ่มรอบ",()=>{draftRounds.push({cutoff:"",dispatch:""});render()},working||draftRounds.length>=8));box.append(tools);
  draftRounds.forEach((r,i)=>{const row=el("div");row.className="bar";row.append(el("strong","รอบ "+(i+1)));for(const [field,label] of [["cutoff","ปิดรับ"],["dispatch","จัดส่ง"]]){const wrap=el("label",label+" "),input=el("input");input.type="time";input.value=r[field];input.disabled=working;input.setAttribute("aria-label",label+" รอบ "+(i+1));input.oninput=()=>r[field]=input.value;wrap.append(input);row.append(wrap)}row.append(btn("ลบรอบ",()=>{draftRounds.splice(i,1);render()},working,"wana-danger"));box.append(row)});
  box.append(btn("บันทึกรอบของวันนี้",()=>saveCalendar(),working),el("p","การปิดวันหรือเปลี่ยนเวลาไม่ย้ายออเดอร์ที่จองไว้แล้ว"));
  return box;
 }
 async function saveCalendar(){
  if(working||!getToken()||!calendarDate||!draftRounds)return;
  const rs=draftRounds.map(x=>({...x})).sort((a,b)=>a.dispatch.localeCompare(b.dispatch));
  if(rs.some((r,i)=>!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(r.cutoff)||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(r.dispatch)||r.cutoff>=r.dispatch||(i>0&&(r.cutoff<=rs[i-1].cutoff||r.dispatch<=rs[i-1].dispatch)))){status("กรุณากรอกเวลาตัดรอบก่อนเวลาส่ง และเรียงรอบไม่ซ้ำกัน");return}
  const day=calendarDate,s=store,v=version;startAction();try{status("กำลังบันทึกรอบจัดส่ง...");const result=await call("wana_set_delivery_day",{p_store:s,p_day:day,p_rounds:rs});if(v!==version||s!==store)return;board.delivery_link.day_overrides={...board.delivery_link.day_overrides,[day]:result.rounds};draftRounds=null;status("บันทึกรอบจัดส่งแล้ว")}catch(e){if(v===version&&s===store)status(explain(e))}finally{if(v===version&&s===store){working=false;render();await load(true)}}
 }

 function render(){
  const r=$("qrRequests"),t=$("qrTables"),count=board.requests.length;
  $("qrQueueTitle").textContent="ออเดอร์รอยืนยัน"+(loaded?" ("+count+")":"");
  $("qrStore").disabled=working;$("qrReload").disabled=working;
  for(const b of qrTabs)b.disabled=working;$("qrOrdersTab").textContent="ออเดอร์ลูกค้า"+(count?" ("+count+")":"");
  r.replaceChildren();t.replaceChildren();const deliveryCard=$("deliveryLinkCard"),history=$("deliveryHistory");deliveryCard.replaceChildren();history.replaceChildren();$("deliveryCalendar").replaceChildren();
  if(!loaded)r.append(el("p","กำลังรอข้อมูลออเดอร์ กรุณากดรีเฟรชหากยังไม่ปรากฏ"));
  else if(!count)r.append(el("p","ไม่มีออเดอร์รอยืนยัน"));
  for(const x of board.requests){
   const card=el("article");card.className="qr-card qr-order-card";card.append(el("h4",(x.channel==="delivery"?"จัดส่ง":"โต๊ะ "+x.table_name)+" · "+money(x.total)),el("p",new Date(x.created_at).toLocaleString("th-TH",{timeZone:"Asia/Bangkok"})+(x.expired?" · หมดเวลา":"")));
   const ul=el("ul");for(const i of x.items||[])ul.append(el("li",i.quantity+" × "+i.name+" · "+money(i.price*i.quantity)+(i.note?" ("+i.note+")":"")));card.append(ul);if(x.channel==="delivery"){contact(card,x);card.append(el("p",x.future_delivery?"ออเดอร์ล่วงหน้า · รับออเดอร์ได้เมื่อถึงวันจัดส่ง":"ยอดนี้เป็นค่าอาหารเท่านั้น กรุณาติดต่อยืนยันพื้นที่ เวลา และค่าจัดส่งก่อนรับออเดอร์"))}
   if(x.expired)card.append(el("p",x.channel==="delivery"?"เลยวันจัดส่งแล้ว กรุณาตรวจสอบกับลูกค้า":"เกิน 2 ชั่วโมงแล้ว กรุณาให้ลูกค้ายืนยันและสั่งใหม่ก่อนรับออเดอร์"));
   card.append(btn(x.expired?"หมดเวลารับ":x.future_delivery?"รอวันจัดส่ง":"รับออเดอร์",()=>confirmOrder(x,true),working||x.expired||x.future_delivery),btn(working&&selected?.id===x.id&&selected.action===false?"กำลังปฏิเสธ…":"ปฏิเสธ",()=>confirmOrder(x,false),working,"wana-danger"));
   if(issue?.id===x.id){const warning=el("p",issue.message);warning.setAttribute("role","alert");card.append(warning)}
   r.append(card);
  }
  for(const x of board.tables){
   const card=el("article");card.className="qr-card";card.append(el("strong","โต๊ะ "+x.name),el("p",x.enabled?"เปิดถึง "+new Date(x.enabled_until).toLocaleString("th-TH",{timeZone:"Asia/Bangkok"}):"ปิดรับออเดอร์"));
   if(selected?.type==="table"&&selected.id===x.id){card.append(el("p","สร้าง QR ใหม่แล้วลิงก์เดิมจะใช้งานไม่ได้"),btn("ยืนยันเปลี่ยน QR",()=>change(x,"rotate"),working),btn("ย้อนกลับ",cancelChoice,working))}
   else card.append(btn(x.enabled?"ต่อเวลา 12 ชม.":"เปิดรับ 12 ชม.",()=>change(x,"enable"),working),btn("ปิดรับ",()=>change(x,"disable"),working||!x.enabled),btn("ดู QR / คัดลอกลิงก์",()=>showQR(x),working||!x.token),btn("เปลี่ยน QR",()=>choose("table",x.id,"rotate"),working||!x.token));
   t.append(card);
  }
  if(loaded){const d=board.delivery_link||{enabled:false};const box=el("article");box.className="qr-card";box.append(el("strong","ลิงก์จัดส่งถาวร"),el("p",d.enabled?"เปิดรับออเดอร์ 24 ชั่วโมง":"หยุดรับออเดอร์จัดส่งชั่วคราว"));if(d.enabled)box.append(el("p","รอบส่งถัดไป: "+roundText(d.next_delivery_at)));if(selected?.type==="delivery"){box.append(el("p","ลิงก์เดิมจะใช้ไม่ได้"),btn("ยืนยันเปลี่ยนลิงก์",()=>changeDelivery("rotate"),working),btn("ย้อนกลับ",cancelChoice,working))}else{box.append(btn("เปิดรับออเดอร์",()=>changeDelivery("enable"),working||d.enabled),btn("หยุดรับชั่วคราว",()=>changeDelivery("disable"),working||!d.enabled),btn("ดู / คัดลอกลิงก์",()=>showQR({...d,channel:"delivery"}),working||!d.token),btn("เปลี่ยนลิงก์",()=>choose("delivery","delivery","rotate"),working||!d.token))}deliveryCard.append(box);if(d.token&&d.local_today)$("deliveryCalendar").append(renderCalendar(d));else $("deliveryCalendar").append(el("p","เปิดรับออเดอร์จัดส่งเพื่อเริ่มตั้งรอบรายวัน"));for(const x of board.deliveries||[]){const card=el("article");card.className="qr-card";card.append(el("h4","จัดส่ง · บิล #"+x.order_no+" · "+money(x.total)));contact(card,x);card.append(btn("พิมพ์ใบออเดอร์จัดส่ง",()=>window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:x.id,kind:"customer"}})),working));history.append(card)}if(!(board.deliveries||[]).length)history.append(el("p","ไม่มีออเดอร์จัดส่งที่รับแล้ว"));}
  const nav=document.querySelector('#wanaNav button[data-view="customerOrders"]'),shortcut=$("qrHomeShortcut");
  const label="QR โต๊ะ / ออเดอร์ลูกค้า"+(count?" ("+count+")":"");if(nav&&nav.textContent!==label)nav.textContent=label;
  const shortLabel="รับออเดอร์ลูกค้า"+(count?" ("+count+")":"");if(shortcut&&shortcut.textContent!==shortLabel)shortcut.textContent=shortLabel;
 }
 function explain(e){const msg=e?.decisionReason||e?.message||"";
 if(msg.includes("Request expired")||msg.includes("Delivery date passed"))return "หมดเวลารับออเดอร์แล้ว กรุณาติดต่อให้ลูกค้าสั่งใหม่";
 if(/kitchen station/i.test(msg))return "กรุณาตรวจจุดผลิตของเมนูในออเดอร์ก่อนรับออเดอร์";
 if(/Price changed|Order total changed/.test(msg))return "ราคาเปลี่ยน กรุณาตรวจยอดกับลูกค้าก่อนให้สั่งใหม่";
 if(/Menu unavailable|Option unavailable|Invalid number of choices/.test(msg))return "กรุณาตรวจสอบเมนูและตัวเลือกที่เปิดขาย";
 if(msg.includes("Delivery round has existing orders"))return "รอบนี้มีออเดอร์อยู่แล้ว กรุณาคงรอบส่งเดิมไว้และจัดการออเดอร์ก่อนปิดวัน";if(msg.includes("Invalid round")||msg.includes("Rounds must be"))return "กรุณาตรวจเวลาตัดรอบและเวลาส่ง ไม่ให้ซ้ำหรือสลับกัน";if(msg.includes("Wait for scheduled delivery day"))return "ยังไม่ถึงวันจัดส่ง";if(e?.status===401||e?.status===403||e?.code==="42501")return "บัญชีนี้ไม่มีสิทธิ์ทำรายการ หรือเซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";if(e?.status===404)return "ระบบรับออเดอร์ยังไม่พร้อม กรุณารีเฟรชหน้า";return "ยังทำรายการไม่สำเร็จ กรุณากดรีเฟรชตรวจสอบสถานะก่อนลองอีกครั้ง"}
 async function load(quiet=false){
  if(!store||working||!getToken())return;
  if(reading&&quiet)return;
  const op=++readSeq,v=version,s=store;reading=true;
  if(!quiet)status("กำลังโหลดออเดอร์...");
  try{
   const b=await call("wana_table_qr_board",{p_store:s});
   if(op!==readSeq||v!==version||s!==store||working)return;
   if(!Array.isArray(b?.tables)||!Array.isArray(b?.requests))throw Error("Invalid board");
   const changed=!loaded||JSON.stringify(board)!==JSON.stringify(b);
   board=b;loaded=true;
   if(selected?.type==="order"&&!board.requests.some(x=>x.id===selected.id))selected=null;
   if(changed)render();
   if(!quiet||changed)status("อัปเดตล่าสุด "+new Date().toLocaleTimeString("th-TH",{timeZone:"Asia/Bangkok"}));
  }catch(e){if(op===readSeq&&v===version&&s===store&&!working)status(explain(e))}
  finally{if(op===readSeq)reading=false}
 }
 function startAction(){working=true;readSeq++;reading=false;render()}
 async function change(x,action){
  if(working||!getToken())return;
  startAction();const s=store,v=version;
  try{status("กำลังอัปเดตโต๊ะ...");const res=await call("wana_set_table_qr",{p_store:s,p_table:x.id,p_action:action});if(v!==version||s!==store)return;selected=null;status("อัปเดตโต๊ะแล้ว");if(action!=="disable"&&res.token)showQR({...x,token:res.token})}
  catch(e){if(v===version&&s===store)status(explain(e))}
  finally{if(v===version&&s===store){working=false;render();await load(true)}}
 }
 async function changeDelivery(action){if(working||!getToken())return;startAction();const s=store,v=version;try{status("กำลังอัปเดตลิงก์จัดส่ง...");const result=await call("wana_set_delivery_link",{p_store:s,p_action:action});if(v!==version||s!==store)return;selected=null;status("อัปเดตลิงก์จัดส่งแล้ว");if(action!=="disable"&&result.token)showQR({...result,channel:"delivery"})}catch(e){if(v===version&&s===store)status(explain(e))}finally{if(v===version&&s===store){working=false;render();await load(true)}}}
 $("qrBackHome").onclick=()=>document.querySelector('#wanaNav [data-view="home"]')?.click();
 $("qrBackSale").onclick=()=>window.dispatchEvent(new Event("wana:pos-sale"));
 function confirmOrder(shown,accept){
  if(working)return;
  const x=board.requests.find(row=>row.id===shown.id);
  if(!x||JSON.stringify(x)!==JSON.stringify(shown)){
   render();status("ข้อมูลออเดอร์เปลี่ยนแล้ว กรุณาตรวจสอบรายการล่าสุด");return;
  }
  if(accept&&(x.expired||x.future_delivery))return;
  if(!accept){
   selected={type:"order",id:x.id,action:false};issue=null;
   $("qrOutcome").hidden=true;$("qrOutcome").replaceChildren();
   return decide(x,false);
  }
  const label=x.channel==="delivery"?"จัดส่ง · "+roundText(x.scheduled_delivery_at):"โต๊ะ "+x.table_name;
  const prompt=accept?(x.channel==="delivery"?"ตรวจสอบพื้นที่ เวลา และค่าจัดส่งแล้ว ยืนยันรับออเดอร์?":"ยืนยันรับออเดอร์?"):"ยืนยันปฏิเสธออเดอร์นี้?";
  const box=$("qrOutcome");
  selected={type:"order",id:x.id,action:accept};issue=null;
  const cancel=()=>{selected=null;box.hidden=true;box.replaceChildren()};
  box.hidden=false;
  box.replaceChildren(el("h3",label+" · "+money(x.total)),...(x.items||[]).map(i=>el("p",i.quantity+" × "+i.name)),el("strong",prompt));
  const controls=el("div");controls.className="bar";
  controls.append(btn(accept?"ยืนยันรับออเดอร์":"ยืนยันปฏิเสธ",()=>{
   const latest=board.requests.find(row=>row.id===x.id);
   if(!latest||JSON.stringify(latest)!==JSON.stringify(x)||selected?.id!==x.id){
    outcome("ข้อมูลเปลี่ยนแล้ว กรุณาตรวจรายการล่าสุด");return;
   }
   return decide(latest,accept);
  },false,accept?"":"wana-danger"),btn("ย้อนกลับ",cancel));
  box.append(controls);box.scrollIntoView({block:"center"});
 }
 function outcome(message){
  const box=$("qrOutcome");box.hidden=false;
  box.replaceChildren(el("strong",message),btn("กลับรายการออเดอร์",()=>{box.hidden=true;$("qrQueueTitle").scrollIntoView({block:"center"})}),btn("กลับเมนูหลัก",()=>$("qrBackHome").click()));
 }
 async function decide(x,accept){
  if(accept&&x.future_delivery)return;
  if(!getToken()){outcome("กรุณาเข้าสู่ระบบใหม่");return}if(working||selected?.type!=="order"||selected.id!==x.id||selected.action!==accept)return;
  const s=store,v=version;let saved=false;
  try{
   if(accept)outcome("กำลังบันทึกออเดอร์…");startAction();
   status("กำลังบันทึกออเดอร์...");const res=await call("wana_decide_table_request",{p_store:s,p_request:x.id,p_accept:accept});if(v!==version||s!==store)return;
   if(!["accepted","rejected"].includes(res?.status))throw Error("Unknown response");
   saved=true;
   if(accept)outcome((res.status==="accepted"?"รับออเดอร์แล้ว · บิล #"+res.order_no:"ปฏิเสธออเดอร์แล้ว")+" · "+money(x.total));
   selected=null;board={...board,requests:board.requests.filter(a=>a.id!==x.id)};
   status(res.status==="accepted"?"รับออเดอร์ #"+res.order_no+" แล้ว":res.status==="rejected"?"ปฏิเสธแล้ว":"ตรวจสอบสถานะอีกครั้ง");
   const ids=window.WanaPrintConnect?.dispatchItemIds?.(res,res.order_id);
   if(res.status==="accepted"&&!res.existing&&ids?.length&&(x.channel==="delivery"||window.WanaPrintConnect?.autoPrintEnabled?.()))window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:s,orderId:res.order_id,kind:"kitchen",itemIds:ids,auto:!!window.WanaPrintConnect?.autoPrintEnabled?.()}}));
   if(res.status==="accepted")$("posReload")?.click();
  }catch(e){if(v===version&&s===store){if(saved){status("บันทึกแล้ว กรุณาตรวจใบพิมพ์");return}issue={id:x.id,message:explain(e)};if(accept)outcome(issue.message);status(issue.message)}}
  finally{if(v===version&&s===store){working=false;render();await load(true)}}
 }
 $("qrReload").onclick=()=>load();
 $("qrStore").onchange=()=>{if(working)return;$("qrOutcome").hidden=true;version++;readSeq++;reading=false;store=$("qrStore").value;board={tables:[],requests:[]};loaded=false;selected=null;calendarDate="";draftRounds=null;render();load()};
 window.addEventListener("wana:customer-orders-open",()=>load());
 function clear(){$("qrOutcome").hidden=true;$("qrOutcome").replaceChildren();issue=null;version++;readSeq++;reading=working=false;showQrTab("orders");clearInterval(timer);store="";stores=[];board={tables:[],requests:[]};loaded=false;selected=null;calendarDate="";draftRounds=null;if($("qrDialog").open)$("qrDialog").close();panel.hidden=true;if($("qrHomeShortcut"))$("qrHomeShortcut").hidden=true;render();status("")}
 function open(list){clear();stores=list.filter(s=>s.tableRead&&s.orderRead&&s.orderWrite&&s.menuRead);if(!stores.length)return;store=stores[0].id;$("qrStore").replaceChildren(...stores.map(s=>{const o=el("option",s.name);o.value=s.id;return o}));panel.hidden=false;if($("qrHomeShortcut"))$("qrHomeShortcut").hidden=false;load();timer=setInterval(()=>load(true),8000)}
 function refreshStores(list){
  const next=list.filter(s=>s.tableRead&&s.orderRead&&s.orderWrite&&s.menuRead);
  if(!next.some(s=>s.id===store)){open(list);return;}
  stores=next;$("qrStore").replaceChildren(...stores.map(s=>{const o=el("option",s.name);o.value=s.id;return o}));$("qrStore").value=store;
 }
 return {open,clear,refreshStores};
};
