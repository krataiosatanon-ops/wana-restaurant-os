"use strict";
window.createWanaOrders=function({request,getToken}){
 const root=document.getElementById("orderPanel");
 root.innerHTML=`<hr><h2>โต๊ะและรับออเดอร์</h2>
 <p class="note">บันทึกออเดอร์ แล้วติดตามรายการ แก้ไขบิล และพิมพ์ใบครัวได้จากโต๊ะและบิล</p>
 <label for="posStore">ร้าน / สาขา</label><select id="posStore"></select>
 <p id="posStatus" role="status" aria-live="polite"></p>
 <button id="posReload" type="button">โหลดข้อมูลใหม่</button>
 <div id="posTableTabs" class="wana-subtabs" data-area="tables" role="tablist" aria-label="โต๊ะและบิล"><button id="posTableMonitorTab" type="button" role="tab" aria-controls="posTableMonitor" aria-selected="true">มอนิเตอร์โต๊ะและบิล</button><button id="posTableManageTab" type="button" role="tab" aria-controls="posTableManage" aria-selected="false" tabindex="-1">เพิ่มโต๊ะ</button></div>
 <section id="posTableManage" data-area="tables" role="tabpanel" aria-labelledby="posTableManageTab" hidden><form id="posTableForm" class="menu-card"><h3 id="posTableTitle">เพิ่มโต๊ะ</h3><label for="posTableName">ชื่อโต๊ะ</label><input id="posTableName" required maxlength="100"><label for="posSeats">จำนวนที่นั่ง (ไม่บังคับ)</label><input id="posSeats" type="number" min="1" max="100" step="1"><label class="menu-check"><input id="posTableActive" type="checkbox" checked>เปิดใช้งานโต๊ะ</label><button type="submit">บันทึกโต๊ะ</button><button id="posTableCancel" type="button" hidden>ยกเลิก</button></form></section>
 <section id="posTableMonitor" data-area="tables" role="tabpanel" aria-labelledby="posTableMonitorTab"><h3>สถานะโต๊ะ</h3><div id="posTables" class="menu-layout"></div><h3>บิลที่เปิดอยู่</h3><div id="posOpenOrders"></div></section>
 <section id="posComposer" hidden>

 <div id="posAppendBanner" class="menu-card" hidden><strong id="posAppendTitle"></strong><p>รายการที่เลือกจะเพิ่มในบิลเดิม</p><button id="posAppendReload" type="button">โหลดบิลล่าสุด</button><button id="posAppendCancel" type="button">กลับไปโต๊ะและบิล</button></div>
 <div id="posOrderContext" class="wana-order-context">
  <div><span class="wana-context-label">ประเภทออเดอร์</span><select id="posChannel" hidden aria-hidden="true" tabindex="-1"><option value="dine_in">ทานที่ร้าน</option><option value="takeaway">กลับบ้าน</option></select><div class="wana-channel-buttons"><button type="button" id="posDineIn">ทานที่ร้าน</button><button type="button" id="posTakeaway">กลับบ้าน</button></div></div>
  <div id="posTablePicker"><span class="wana-context-label">โต๊ะ</span><select id="posTable" hidden aria-hidden="true" tabindex="-1"></select><button id="posChooseTable" type="button" aria-haspopup="dialog">เลือกโต๊ะ</button></div>
 </div>
 <dialog id="posReviewSale" style="max-width:90vw;border:0;border-radius:14px;padding:20px"><h3 id="posReviewTitle"></h3><p id="posReviewSummary"></p><div class="bar"><button type="button" id="posReviewBack">กลับตะกร้า</button><button type="button" id="posReviewOK">ยืนยัน</button></div></dialog>
 <dialog id="posTableDialog" aria-labelledby="posTableDialogTitle"><div class="bar"><h3 id="posTableDialogTitle">เลือกโต๊ะ</h3><button id="posTableClose" type="button">ปิด</button></div><div id="posTableButtons" class="wana-table-grid"></div></dialog>
 <div class="menu-layout"><div class="menu-card"><h3>เลือกอาหาร</h3><label for="posSearch">ค้นหา</label><input id="posSearch" type="search"><label for="posCategory">หมวดหลัก</label><select id="posCategory"></select><div id="posSubcategoryFilter" hidden><label for="posSubcategory">หมวดย่อย</label><select id="posSubcategory"></select></div><div id="posMenu"></div></div><div class="menu-card" id="posItemEditor" hidden><h3 id="posItemTitle"></h3><div id="posChoices"></div><label for="posQty">จำนวน</label><input id="posQty" type="number" min="1" max="99" step="1" value="1"><label for="posNote">หมายเหตุถึงครัว</label><textarea id="posNote" maxlength="300" rows="2"></textarea><p id="posPrice"></p><p id="posChoiceWarning"></p><button id="posAdd" type="button">เพิ่มลงตะกร้า</button><button id="posItemCancel" type="button">ยกเลิก</button></div></div>
 <div class="menu-card"><h3>ตะกร้าอาหาร</h3><div id="posCart"></div><h3 id="posTotal"></h3><label class="menu-check"><input id="posAutoPrint" type="checkbox" checked>พิมพ์ใบครัวหลังบันทึก</label><div id="posSaveHint" role="status" style="color:#91391d;font-weight:600"></div><div id="posSaveMessage" role="status"></div><button id="posSubmit" type="button">บันทึกออเดอร์</button><button id="posDiscard" type="button">ล้างตะกร้า</button></div><button id="posCartJump" type="button" hidden>ดูตะกร้า</button>
 </section>
 <dialog id="posTableDetails" aria-labelledby="posTableDetailsTitle" style="width:min(680px,94vw);max-height:85vh;overflow:auto"><div class="bar"><h3 id="posTableDetailsTitle">รายละเอียดโต๊ะ</h3><button type="button" id="posDetailsClose">ปิด</button></div><div class="bar"><button type="button" id="posDetailsCurrent">บิลปัจจุบัน</button><button type="button" id="posDetailsToday">บิลวันนี้ (รวมที่ชำระแล้ว)</button><button type="button" id="posDetailsReload">รีเฟรช</button></div><p id="posDetailsStatus" role="status" aria-live="polite"></p><div id="posDetailsRows"></div></dialog>
 <dialog id="posCancelOrderDialog" aria-labelledby="posCancelOrderHeading"><form id="posCancelOrderForm"><h3 id="posCancelOrderHeading">ยกเลิกออเดอร์</h3><p id="posCancelOrderDescription"></p><label for="posCancelOrderReason">เหตุผลที่ยกเลิก</label><textarea id="posCancelOrderReason" rows="3" maxlength="300" required></textarea><p class="note">ยกเลิกได้เฉพาะบิลเปิดที่ยังไม่มีรายการรับชำระเงิน ระบบเก็บประวัติและเหตุผลไว้</p><div class="bar"><button type="submit" id="posCancelOrderConfirm" class="wana-danger">ยืนยันยกเลิกออเดอร์</button><button type="button" id="posCancelOrderClose">กลับ</button></div></form></dialog>
 <dialog id="posEditBillDialog" aria-labelledby="posEditBillTitle" style="width:min(720px,94vw);max-height:88vh;overflow:auto"><div class="bar"><h3 id="posEditBillTitle">รายการในบิล</h3><button id="posEditBillClose" type="button">ปิด</button></div><p id="posEditBillStatus" role="status" aria-live="polite"></p><div id="posEditBillItems"></div><div id="posEditBillTotal"></div><div class="bar"><button id="posEditBillSave" type="button">บันทึกการแก้ไข</button><button id="posEditBillAdd" type="button">เพิ่มรายการในบิลนี้</button><button id="posEditBillPrint" type="button">พิมพ์ใบครัวซ้ำ</button><button id="posEditBillReload" type="button">โหลดบิลล่าสุด</button></div></dialog>`;
 const $=id=>document.getElementById(id), make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const cash=c=>(c/100).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท";
 const cents=n=>Math.round(Number(n)*100);
 let stores=[], store="", tables=[], categories=[], items=[], stations=[], groups=[], opts=[], orders=[], cart=[], item=null, edit=null, busy=false, loaded=false, version=0, retry=null, cancelTarget=null, availabilityTimer=null, refreshing=false;
 let tableTab="monitor",appendTarget=null,editSnapshot=null,editChanges=new Map(),editBusy=false,editRequest=null,editSeq=0;
 const status=t=>{$("posStatus").textContent=t;$("posSaveMessage").textContent=t==="โหลดข้อมูลจริงแล้ว"?"":t};
 const allowed=()=>stores.find(s=>s.id===store);
 const canOrder=()=>!!allowed()?.orderWrite&&!!allowed()?.orderRead&&!!allowed()?.menuRead&&!!allowed()?.tableRead;
 const canTable=()=>!!allowed()?.tableWrite&&!!allowed()?.tableRead;
 const canCancelOrder=()=>!!allowed()?.orderCancel&&!!allowed()?.orderRead;
 const canPay=()=>!!allowed()?.paymentRead&&!!allowed()?.paymentWrite;
 function showTableTab(next,focus=false){
  tableTab=next==="manage"&&canTable()?"manage":"monitor";
  for(const [key,button,panel] of [["monitor","posTableMonitorTab","posTableMonitor"],["manage","posTableManageTab","posTableManage"]]){
   const active=tableTab===key;$(button).classList.toggle("active",active);$(button).setAttribute("aria-selected",String(active));$(button).tabIndex=active?0:-1;$(panel).hidden=!active;
  }
  $("posTableManageTab").hidden=!canTable();
  if(focus)$(tableTab==="monitor"?"posTableMonitorTab":"posTableManageTab").focus();
 }
 $("posTableMonitorTab").onclick=()=>showTableTab("monitor");
 $("posTableManageTab").onclick=()=>showTableTab("manage");
 $("posTableTabs").addEventListener("keydown",event=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(event.key)){event.preventDefault();showTableTab(event.key==="Home"?"monitor":event.key==="End"?"manage":tableTab==="monitor"?"manage":"monitor",true);}});
 function goPay(target){if(busy||retry||!loaded||!canPay())return;document.querySelector('#wanaNav button[data-view="cashier"]')?.click();window.dispatchEvent(new CustomEvent("wana:pay-target",{detail:{storeId:store,...target}}));}
 async function paymentBoard(){return request("/rest/v1/rpc/wana_payment_board",{method:"POST",token:getToken(),body:{p_store:store},signal:AbortSignal.timeout(20000)});}
 function unpaidOrders(rows,board){if(!Array.isArray(board))return rows;const byId=new Map(board.map(b=>[b.id,b]));return rows.filter(o=>{const b=byId.get(o.id);return !(b&&Number(b.total)>0&&Number(b.remaining)===0);});}
 function fill(el,rows,placeholder){const prev=el.value;el.replaceChildren();if(placeholder!==undefined){const e=make("option",placeholder);e.value="";el.append(e);}for(const r of rows){const e=make("option",r.name);e.value=r.id;el.append(e);}if(rows.some(r=>r.id===prev))el.value=prev;}
 function activeCategory(category){
  if(!category?.active)return false;
  if(!category.parent_id)return true;
  return categories.some(parent=>parent.id===category.parent_id&&!parent.parent_id&&parent.active);
 }
 function sellable(menuItem){
  if(!menuItem?.active)return false;
  const category=categories.find(c=>c.id===menuItem.category_id);
  return activeCategory(category)&&stations.some(s=>s.id===(menuItem.station_id||category.station_id)&&s.active);
 }
 function fillSubcategories(reset=false){
  const parent=$("posCategory").value;
  if(reset)$("posSubcategory").value="";
  const children=parent?categories.filter(c=>c.parent_id===parent&&activeCategory(c)):[];
  fill($("posSubcategory"),children,"ทุกหมวดย่อย");
  $("posSubcategoryFilter").hidden=!parent||!children.length;
 }
 function fillCategories(){
  fill($("posCategory"),categories.filter(c=>!c.parent_id&&c.active),"ทุกหมวด");
  fillSubcategories();
 }
 function resetTable(){edit=null;$("posTableForm").reset();$("posTableTitle").textContent="เพิ่มโต๊ะ";$("posTableCancel").hidden=true;}
 function resetItem(){item=null;$("posItemEditor").hidden=true;$("posChoices").replaceChildren();$("posNote").value="";$("posQty").value="1";}
 async function api(table,params={},method="GET",body){const token=getToken();if(!token||!store)throw Error("No session");return request("/rest/v1/"+table+"?"+new URLSearchParams(params),{method,body,token,prefer:method==="GET"?undefined:"return=representation",signal:AbortSignal.timeout(20000)});}
 function btn(text,fn){const b=make("button",text);b.type="button";b.onclick=fn;return b;}
 function closeTables(){const d=$("posTableDialog");if(d.open)d.close();}
 function contextChange(channel,table){
  if(busy||retry||appendTarget||!loaded||!canOrder())return false;
  const oldChannel=$("posChannel").value,oldTable=$("posTable").value;
  if(channel===oldChannel&&(channel!=="dine_in"||table===oldTable))return true;
  if((cart.length||item)&&(oldChannel!==channel||oldTable&&oldTable!==table)&&!confirm("เปลี่ยนประเภทหรือโต๊ะของรายการที่ยังไม่ได้บันทึกทั้งหมด?"))return false;
  $("posChannel").value=channel;
  if(channel==="dine_in")$("posTable").value=table||"";
  else $("posTable").value="";
  sync();return true;
 }
 function renderTablePicker(){
  const out=$("posTableButtons");out.replaceChildren();
  const available=tables.filter(t=>t.active);
  if(!available.length)out.append(make("p","ยังไม่มีโต๊ะที่เปิดใช้งาน กรุณาเพิ่มโต๊ะในหน้าจัดการโต๊ะ"));
  for(const t of available){
   const count=orders.filter(o=>o.table_id===t.id).length;
   const b=btn(t.name,()=>{if(contextChange("dine_in",t.id))closeTables();});
   b.append(make("small",count?"มีบิลเปิด "+count+" บิล":"ไม่มีบิลเปิด"));
   b.classList.toggle("active",t.id===$("posTable").value);
   b.setAttribute("aria-pressed",String(t.id===$("posTable").value));out.append(b);
  }
 }
 function syncContext(){
  const locked=busy||!!retry||!!appendTarget||!loaded||!canOrder(),dine=$("posChannel").value==="dine_in";
  $("posOrderContext").hidden=!!appendTarget;$("posAppendBanner").hidden=!appendTarget;$("posAppendCancel").disabled=busy||!!retry;$("posAppendReload").disabled=busy||!!retry;
  $("posAppendTitle").textContent=appendTarget?"เพิ่มรายการในบิล #"+appendTarget.order_no+" · "+(appendTarget.channel==="dine_in"?tables.find(t=>t.id===appendTarget.table_id)?.name||"ทานที่ร้าน":appendTarget.channel==="delivery"?"จัดส่ง":"กลับบ้าน"):"";
  for(const [id,active] of [["posDineIn",dine],["posTakeaway",!dine]]){
   const b=$(id);b.disabled=locked;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));
  }
  $("posTablePicker").hidden=!dine;
  $("posChooseTable").disabled=locked;
  $("posChooseTable").textContent=tables.find(t=>t.active&&t.id===$("posTable").value)?.name||"เลือกโต๊ะ";
  if(locked||!dine)closeTables();
 }
 function sync(){
  $("posStore").disabled=busy||cart.length>0||!!retry||!!appendTarget;$("posReload").disabled=busy||!!retry;
  $("posTableForm").hidden=!canTable();$("posComposer").hidden=!canOrder();
  showTableTab(tableTab);
  for(const el of $("posTableForm").querySelectorAll("input,button"))el.disabled=busy||!!retry||!loaded;
  for(const id of ["posChannel","posTable","posSearch","posCategory","posSubcategory","posQty","posNote","posAdd","posItemCancel","posDiscard"])$(id).disabled=busy||!!retry||!loaded;
  for(const el of root.querySelectorAll("#posTables button,#posMenu button,#posChoices input,#posCart button,#posCart textarea,#posTableButtons button,#posOpenOrders button"))el.disabled=busy||!!retry||!loaded;
  for(const el of root.querySelectorAll("#posMenu button[data-unavailable]"))el.disabled=true;
  $("posCancelOrderConfirm").disabled=busy||!!retry||!loaded||!canCancelOrder();
  $("posCancelOrderClose").disabled=busy;
  for(const el of root.querySelectorAll("#posCart button[data-menu-add]"))el.disabled=busy||!!retry||!loaded||!sellable(items.find(i=>i.id===el.dataset.menuAdd));
  $("posTable").disabled=busy||!!retry||!loaded||$("posChannel").value==="takeaway";
  $("posSubmit").disabled=busy||!loaded||(!retry&&(!cart.length||!!item||appendTarget?.needsReload||cart.some(line=>!sellable(items.find(i=>i.id===line.menu_item_id)))));$("posSubmit").textContent=retry?"ตรวจสอบ / ลองบันทึกเดิมอีกครั้ง":appendTarget?"บันทึกเพิ่มในบิล #"+appendTarget.order_no:"บันทึกออเดอร์";$("posAutoPrint").disabled=busy||!!retry;
  syncContext();
  const unavailable=cart.find(line=>!sellable(items.find(i=>i.id===line.menu_item_id)));
  $("posSaveHint").textContent=busy||retry||!loaded?"":item?"เลือก "+item.name+" ค้างอยู่ กดเพิ่มลงตะกร้าหรือยกเลิกรายการที่เลือก":unavailable?"กรุณานำ "+unavailable.name+" ออก หรือเปิดขายก่อนบันทึก":!cart.length||appendTarget?"":$("posChannel").value==="dine_in"&&!tables.some(t=>t.active&&t.id===$("posTable").value)?"เลือกโต๊ะก่อนบันทึก หรือเลือกกลับบ้าน":"";
 }
 const editDialog=$("posEditBillDialog");
 const editStatus=text=>{$("posEditBillStatus").textContent=text;};
 const orderRpc=(name,body)=>request("/rest/v1/rpc/"+name,{method:"POST",token:getToken(),body,signal:AbortSignal.timeout(25000)});
 function syncBillEditor(){
  const locked=editBusy||!!editRequest,editable=!!editSnapshot?.can_edit&&canOrder();
  for(const input of $("posEditBillItems").querySelectorAll("input,button"))input.disabled=locked||!editable||input.dataset.forbidden==="true";
  const invalid=[...$("posEditBillItems").querySelectorAll("input")].some(input=>!input.disabled&&!input.checkValidity());
  $("posEditBillSave").hidden=!editable&&!editRequest;$("posEditBillSave").disabled=editBusy||(!editRequest&&(!editable||!editChanges.size||invalid));$("posEditBillSave").textContent=editRequest?"ตรวจสอบ / ลองบันทึกเดิมอีกครั้ง":"บันทึกการแก้ไข";
  $("posEditBillAdd").hidden=!editable;$("posEditBillAdd").disabled=locked||editChanges.size>0;
  $("posEditBillPrint").disabled=locked||!editSnapshot||editChanges.size>0;
  $("posEditBillReload").disabled=locked;$("posEditBillClose").disabled=locked;
 }
 function renderBillEditor(){
  const out=$("posEditBillItems");out.replaceChildren();
  const snap=editSnapshot;if(!snap){$("posEditBillTotal").replaceChildren();syncBillEditor();return;}
  $("posEditBillTitle").textContent="บิล #"+snap.order_no+" · รายการอาหาร";
  const active=(snap.items||[]).filter(line=>line.kitchen_status!=="cancelled");
  if(!active.length)out.append(make("p","ไม่มีรายการอาหารในบิลนี้"));
  for(const line of active){
   const card=make("article");card.className="menu-card";card.dataset.orderItem=line.id;
   const choices=Array.isArray(line.options)?line.options:[],unit=cents(line.unit_price)+choices.reduce((n,o)=>n+cents(o.price_delta||0),0);
   card.append(make("strong",line.item_name),make("p","ราคาต่อหน่วย "+cash(unit)));
   if(choices.length||line.note)card.append(make("small",[...choices.map(o=>o.option_name),line.note].filter(Boolean).join(" · ")));
   const changed=editChanges.get(line.id),qty=changed===undefined?Number(line.quantity):changed;
   if(snap.can_edit&&canOrder()){
    const label=make("label","จำนวน"),input=make("input");input.type="number";input.min=snap.can_reduce?"1":String(line.quantity);input.max="99";input.step="1";input.value=String(qty||line.quantity);input.setAttribute("aria-label","จำนวน "+line.item_name);input.dataset.itemId=line.id;
    if(qty===0){card.append(make("p","จะยกเลิกรายการนี้เมื่อกดบันทึก"));input.dataset.forbidden="true";input.hidden=true;}
    input.oninput=()=>{if(editBusy||editRequest)return;const n=Number(input.value);if(!input.value||!Number.isInteger(n)||n<1||n>99||(!snap.can_reduce&&n<Number(line.quantity))){input.setCustomValidity("จำนวนต้องเป็นจำนวนเต็ม 1–99 และเป็นไปตามสิทธิ์");editStatus("ตรวจสอบจำนวนรายการให้ถูกต้อง");$("posEditBillSave").disabled=true;return;}input.setCustomValidity("");if(n===Number(line.quantity))editChanges.delete(line.id);else editChanges.set(line.id,n);editStatus(editChanges.size?"มีการแก้ไขที่ยังไม่บันทึก":"");renderBillTotals();syncBillEditor();};
    label.append(input);card.append(label);
    if(snap.can_reduce){const cancel=btn(qty===0?"คืนรายการ":"ยกเลิกเฉพาะรายการ",()=>{if(editBusy||editRequest)return;if(editChanges.get(line.id)===0)editChanges.delete(line.id);else{if(snap.can_cancel_order===false&&!active.some(other=>other.id!==line.id&&(editChanges.get(other.id)??Number(other.quantity))>0)){editStatus("ยกเลิกรายการสุดท้ายต้องให้ผู้จัดการหรือเจ้าของร้านยกเลิกทั้งบิล");return;}editChanges.set(line.id,0);}editStatus(editChanges.size?"มีการแก้ไขที่ยังไม่บันทึก":"");renderBillEditor();});cancel.className=qty===0?"":"wana-danger";card.append(cancel);}
   }else card.append(make("p","จำนวน "+line.quantity+" · "+cash(unit*Number(line.quantity))));
   out.append(card);
  }
  renderBillTotals();
  syncBillEditor();
 }
 function renderBillTotals(){
  const snap=editSnapshot,out=$("posEditBillTotal");out.replaceChildren();if(!snap)return;
  let subtotal=0;for(const line of snap.items.filter(x=>x.kitchen_status!=="cancelled")){
   const qty=editChanges.has(line.id)?editChanges.get(line.id):Number(line.quantity);
   const extra=(line.options||[]).reduce((n,x)=>n+cents(x.price_delta||0),0);subtotal+=qty*(cents(line.unit_price)+extra);
  }
  const discount=snap.discount_type==="percent"?Math.round(subtotal*Math.round(Number(snap.discount_value||0)*100)/10000):Math.min(subtotal,cents(snap.discount||0));
  out.append(make("p","ยอดก่อนลด "+cash(subtotal)),make("p","ส่วนลด "+cash(discount)),make("strong",(editChanges.size?"ยอดหลังแก้ไข ":"ยอดบิลที่บันทึก ")+cash(Math.max(0,subtotal-discount))));
  if(editChanges.size)out.append(make("small","ยอดใหม่จะบันทึกเมื่อกดบันทึกการแก้ไข"));
 }
 function closeBillEditor(force=false){
  if(!force&&(editBusy||editRequest))return false;
  if(!force&&editChanges.size&&!confirm("ออกจากบิลโดยไม่บันทึกการแก้ไข?"))return false;
  editSeq++;editSnapshot=null;editChanges=new Map();editRequest=null;editBusy=false;if(editDialog.open)editDialog.close();renderBillEditor();return true;
 }
 async function openBillEditor(order){
  if(busy||retry||editRequest||!loaded||!getToken()||!allowed()?.orderRead)return;
  closeDetails();const seq=++editSeq,storeId=store;editSnapshot=null;editChanges=new Map();editBusy=true;editStatus("กำลังโหลดบิลล่าสุด...");renderBillEditor();if(!editDialog.open)editDialog.showModal();
  try{const snap=await orderRpc("wana_order_edit_snapshot",{p_store:storeId,p_order:order.id});if(seq!==editSeq||store!==storeId||!getToken())return;if(snap?.id!==order.id||typeof snap.revision!=="string"||!Array.isArray(snap.items))throw Error();editSnapshot=snap;editStatus(snap.can_edit?"แก้จำนวนหรือยกเลิกเฉพาะรายการ แล้วกดบันทึก":Number(snap.paid)>0?"บิลมีการรับชำระแล้ว ดูรายการและพิมพ์ซ้ำได้":"บัญชีนี้หรือสถานะบิลนี้ไม่สามารถแก้รายการได้");renderBillEditor();}
  catch{if(seq===editSeq)editStatus("โหลดบิลไม่สำเร็จ กรุณาปิดแล้วเปิดใหม่");}
  finally{if(seq===editSeq){editBusy=false;syncBillEditor();}}
 }
 async function saveBillChanges(){
  if(editBusy||!editSnapshot||!getToken()||!canOrder())return;
  if(!editRequest){
   if(!editSnapshot.can_edit||!editChanges.size)return;
   if(editSnapshot.can_cancel_order===false&&!editSnapshot.items.some(line=>line.kitchen_status!=="cancelled"&&(editChanges.get(line.id)??Number(line.quantity))>0)){editStatus("ยกเลิกรายการสุดท้ายต้องให้ผู้จัดการหรือเจ้าของร้านยกเลิกทั้งบิล");return;}
   if([...$("posEditBillItems").querySelectorAll("input")].some(input=>!input.checkValidity())){editStatus("ตรวจสอบจำนวนรายการให้ถูกต้อง");return;}
   editRequest={p_store:store,p_order:editSnapshot.id,p_request:crypto.randomUUID(),p_expected_revision:editSnapshot.revision,p_updates:[...editChanges].map(([item_id,quantity])=>({item_id,quantity})),p_additions:[]};
  }
  const seq=editSeq,storeId=store,body=editRequest;editBusy=true;syncBillEditor();editStatus("กำลังบันทึกการแก้ไข...");
  try{
   const saved=await orderRpc("wana_edit_order_items",body);if(seq!==editSeq||store!==storeId||!getToken())return;
   if(saved?.id!==body.p_order||typeof saved.revision!=="string"||!Array.isArray(saved.items))throw Error();
   editRequest=null;editChanges=new Map();editSnapshot=saved;renderBillEditor();editStatus("บันทึกการแก้ไขในบิล #"+saved.order_no+" แล้ว");
   await load();window.dispatchEvent(new CustomEvent("wana:order-changed",{detail:{storeId,orderId:saved.id}}));
  }catch(error){if(seq===editSeq){if([400,401,403,404,409,422].includes(error?.status)){editRequest=null;editSnapshot.can_edit=false;editStatus("บิลหรือสิทธิ์มีการเปลี่ยนแปลง กรุณาโหลดบิลล่าสุดก่อนแก้ไขอีกครั้ง");}else editStatus("ยังไม่ทราบผลบันทึก กดตรวจสอบ / ลองบันทึกเดิมอีกครั้ง เพื่อป้องกันรายการซ้ำ");}}
  finally{if(seq===editSeq){editBusy=false;syncBillEditor();}}
 }
 async function startAppend(order){
  if(busy||retry||!loaded||!canOrder()||editBusy||editRequest)return;
  if((cart.length||item)&&!confirm("ล้างตะกร้าที่ยังไม่บันทึก แล้วเพิ่มรายการในบิลนี้?"))return;
  const storeId=store,seq=++editSeq;editBusy=true;syncBillEditor();
  try{
   const snap=await orderRpc("wana_order_edit_snapshot",{p_store:storeId,p_order:order.id});if(seq!==editSeq||storeId!==store||!getToken())return;
   if(snap?.id!==order.id||!snap.can_edit||typeof snap.revision!=="string")throw Error();
   closeDetails();closeBillEditor(true);appendTarget=snap;cart=[];resetItem();$("posChannel").value=snap.channel==="dine_in"?"dine_in":"takeaway";$("posTable").value=snap.table_id||"";renderCart();sync();status("เลือกรายการที่ต้องการเพิ่มในบิล #"+snap.order_no);window.dispatchEvent(new Event("wana:pos-sale"));
  }catch{if(seq===editSeq){editStatus("เพิ่มรายการไม่ได้ บิลอาจมีการชำระแล้ว กรุณาโหลดบิลล่าสุด");status("เพิ่มรายการไม่ได้ กรุณาเปิดดูบิลล่าสุดอีกครั้ง");}}
  finally{if(seq===editSeq){editBusy=false;syncBillEditor();}}
 }
 $("posEditBillClose").onclick=()=>closeBillEditor();
 editDialog.addEventListener("cancel",e=>{e.preventDefault();closeBillEditor();});
 $("posEditBillSave").onclick=()=>void saveBillChanges();
 $("posEditBillAdd").onclick=()=>{if(editSnapshot&&!editChanges.size)void startAppend(editSnapshot);};
 $("posEditBillReload").onclick=()=>{if(editSnapshot&&!editBusy&&!editRequest&&(!editChanges.size||confirm("โหลดบิลล่าสุดและทิ้งการแก้ไขที่ยังไม่บันทึก?")))void openBillEditor(editSnapshot);};
 $("posEditBillPrint").onclick=()=>{if(!editBusy&&!editRequest&&editSnapshot&&!editChanges.size){const orderId=editSnapshot.id;closeBillEditor();window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId,kind:"kitchen"}}));}};
 $("posAppendCancel").onclick=()=>{if(busy||retry)return;if((cart.length||item)&&!confirm("กลับไปโต๊ะและบิล โดยไม่บันทึกรายการที่เพิ่ม?"))return;appendTarget=null;cart=[];resetItem();renderCart();sync();document.querySelector('#wanaNav button[data-view="tables"]')?.click();};
 $("posAppendReload").onclick=async()=>{
  if(busy||retry||!appendTarget||!getToken())return;
  const v=version,target=appendTarget,storeId=store;busy=true;sync();status("กำลังตรวจบิลล่าสุด...");
  try{const snap=await orderRpc("wana_order_edit_snapshot",{p_store:storeId,p_order:target.id});if(v!==version||store!==storeId||!getToken())return;
   if(snap?.id!==target.id||typeof snap.revision!=="string")throw Error();
   appendTarget={...snap,needsReload:!snap.can_edit};status(snap.can_edit?"โหลดบิล #"+snap.order_no+" ล่าสุดแล้ว กรุณาตรวจรายการในตะกร้าก่อนบันทึก":"บิลนี้รับชำระหรือปิดแล้ว จึงเพิ่มรายการไม่ได้ กรุณากลับไปโต๊ะและบิล");
  }catch{if(v===version){appendTarget.needsReload=true;status("ยังตรวจบิลล่าสุดไม่ได้ กรุณาลองโหลดบิลล่าสุดอีกครั้ง");}}
  finally{if(v===version){busy=false;sync();}}
 };
 let detailTarget=null,detailMode="current",detailSeq=0;
 const detailDialog=$("posTableDetails");
 function closeDetails(){detailSeq++;detailTarget=null;if(detailDialog.open)detailDialog.close();$("posDetailsRows").replaceChildren();}
 $("posDetailsClose").onclick=closeDetails;
 detailDialog.addEventListener("cancel",e=>{e.preventDefault();closeDetails();});
 $("posDetailsCurrent").onclick=()=>{detailMode="current";void loadDetails();};
 $("posDetailsToday").onclick=()=>{detailMode="today";void loadDetails();};
 $("posDetailsReload").onclick=()=>void loadDetails();
 function openDetails(t){if(busy||retry||!loaded||!getToken()||!allowed()?.orderRead)return;detailTarget=t;detailMode="current";$("posTableDetailsTitle").textContent="โต๊ะ "+t.name+" · รายการที่สั่ง";if(!detailDialog.open)detailDialog.showModal();void loadDetails();}
 function bangkokToday(){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const part=t=>parts.find(p=>p.type===t).value;return part("year")+"-"+part("month")+"-"+part("day");}
 async function detailBatch(table,key,ids,select,scope){const output=[];for(let k=0;k<ids.length;k+=40){const rows=await api(table,{...scope,[key]:"in.("+ids.slice(k,k+40).join(",")+")",select});if(!Array.isArray(rows))throw Error("Invalid details");output.push(...rows);}return output;}
 async function loadDetails(){
  if(!detailTarget||!detailDialog.open||!getToken()||!allowed()?.orderRead)return;
  const seq=++detailSeq,storeId=store,t=detailTarget,mode=detailMode,scope={store_id:"eq."+storeId};
  const valid=()=>seq===detailSeq&&store===storeId&&detailDialog.open&&getToken();
  const out=$("posDetailsRows"),message=$("posDetailsStatus");out.replaceChildren();message.textContent="กำลังโหลดรายการ...";
  for(const [id,on] of [["posDetailsCurrent",mode==="current"],["posDetailsToday",mode==="today"]]){$(id).classList.toggle("active",on);$(id).setAttribute("aria-pressed",String(on));}
  try{
   const filter=mode==="today"?{created_at:"gte."+bangkokToday()+"T00:00:00+07:00",status:"neq.cancelled"}:{status:"in.(open,confirmed)"};
   const [raw,board]=await Promise.all([api("orders",{...scope,table_id:"eq."+t.id,channel:"eq.dine_in",...filter,select:"id,order_no,status,discount,created_at",order:"order_no.desc"}),allowed()?.paymentRead?paymentBoard().catch(()=>null):null]);
   if(!valid())return;if(!Array.isArray(raw))throw Error("Invalid orders");
   const rows=mode==="current"?unpaidOrders(raw,board):raw;
   if(!rows.length){message.textContent=mode==="current"?"ไม่มีบิลปัจจุบัน · ดูบิลที่ชำระแล้วได้ที่บิลวันนี้":"ไม่มีบิลวันนี้";return;}
   const lines=await detailBatch("order_items","order_id",rows.map(o=>o.id),"id,order_id,item_name,quantity,unit_price,note,kitchen_status",scope);
   if(!valid())return;
   const extras=await detailBatch("order_item_options","order_item_id",lines.map(i=>i.id),"order_item_id,option_name,price_delta",scope);
   if(!valid())return;
   const payments=new Map((Array.isArray(board)?board:[]).map(b=>[b.id,b]));
   for(const o of rows){
    const card=make("article");card.className="menu-card";const b=payments.get(o.id);
    const paid=o.status==="closed"||(b&&Number(b.total)>0&&Number(b.remaining)===0);
    card.append(make("h4","บิล #"+o.order_no+(paid?" · ปิดการชำระแล้ว":b?" · ค้างชำระ":"")));
    card.append(make("small",new Date(o.created_at).toLocaleString("th-TH",{timeZone:"Asia/Bangkok"})));
    const list=make("ul");let total=0;
    const orderLines=lines.filter(i=>i.order_id===o.id&&i.kitchen_status!=="cancelled");
    for(const i of orderLines){const choices=extras.filter(x=>x.order_item_id===i.id),amount=Number(i.quantity)*(cents(i.unit_price)+choices.reduce((n,x)=>n+cents(x.price_delta),0));total+=amount;const row=make("li",i.quantity+" × "+i.item_name+" · "+cash(amount));if(choices.length||i.note)row.append(make("p",[...choices.map(x=>x.option_name),i.note].filter(Boolean).join(" · ")));list.append(row);}
    if(!orderLines.length)card.append(make("p","ไม่มีรายการอาหาร"));else card.append(list);
    const net=Math.max(0,total-cents(o.discount||0));card.append(make("strong","ยอดบิล "+cash(b?cents(b.total):net)));
    card.append(btn(paid?"ดูรายการในบิล":"ดู / แก้รายการในบิล",()=>void openBillEditor(o)));
    if(!paid&&canOrder())card.append(btn("เพิ่มรายการในบิลนี้",()=>void startAppend(o)));
    card.append(btn("พิมพ์ใบครัวซ้ำ",()=>{closeDetails();window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:o.id,kind:"kitchen"}}));}));
    if(b&&Number(b.remaining)>0&&canPay()){card.append(make("p","ยอดค้าง "+cash(cents(b.remaining))),btn("รับชำระบิลนี้",()=>{closeDetails();goPay({orderId:o.id});}));}
    out.append(card);
   }
   message.textContent=rows.length+" บิล"+(mode==="current"&&allowed()?.paymentRead&&!Array.isArray(board)?" · ยังตรวจสอบยอดชำระไม่ได้":"");
  }catch{if(valid())message.textContent="โหลดรายละเอียดไม่ได้ กรุณากดรีเฟรช";}
 }
 function renderTables(){
  const out=$("posTables");out.replaceChildren();const active=tables.filter(t=>t.active);fill($("posTable"),active,"เลือกโต๊ะ");
  if(!tables.length)out.append(make("p","ยังไม่มีโต๊ะในฐานข้อมูล"));
  for(const t of tables){
   const box=make("article");box.className="menu-card";
   const count=orders.filter(o=>o.table_id===t.id).length;
   box.append(allowed()?.orderRead?btn(t.name,()=>openDetails(t)):make("strong",t.name),make("p",!t.active?"ปิดใช้งาน":!allowed()?.orderRead?"เปิดใช้งาน":count?"มีบิลเปิด "+count+" บิล":"ไม่มีบิลเปิด"),make("small",t.seats?t.seats+" ที่นั่ง":""));
   if(t.active&&canOrder())box.append(btn("รับออเดอร์",()=>{if(contextChange("dine_in",t.id)){window.dispatchEvent(new Event("wana:pos-sale"));$("posComposer").scrollIntoView({block:"start"});}}));
   if(allowed()?.orderRead)box.append(btn("ดูรายละเอียด",()=>openDetails(t)));
   if(count&&canPay())box.append(btn("รับชำระเงิน",()=>goPay({tableId:t.id})));
   if(canTable())box.append(btn("แก้ไขโต๊ะ",()=>{showTableTab("manage");edit=t.id;$("posTableTitle").textContent="แก้ไขโต๊ะ";$("posTableName").value=t.name;$("posSeats").value=t.seats??"";$("posTableActive").checked=t.active;$("posTableCancel").hidden=false;$("posTableName").focus();}));
   out.append(box);
  }
  const outOrders=$("posOpenOrders");outOrders.replaceChildren();
  if(!allowed()?.orderRead){outOrders.append(make("p","บัญชีนี้ไม่มีสิทธิ์ดูบิล"));return;}
  if(!orders.length)outOrders.append(make("p","ไม่มีบิลที่เปิดอยู่"));
  for(const o of orders){
   const t=tables.find(t=>t.id===o.table_id),box=make("article");box.className="menu-card";
   box.append(make("p","#"+o.order_no+" · "+(o.channel==="takeaway"?"กลับบ้าน":o.channel==="delivery"?"จัดส่ง":t?.name||o.channel)+" · "+(o.status==="open"?"เปิดบิล":"ยืนยันแล้ว")));
   box.append(btn("ดู / แก้รายการในบิล",()=>void openBillEditor(o)));
   if(canOrder())box.append(btn("เพิ่มรายการในบิลนี้",()=>void startAppend(o)));
   for(const [kind,label] of [["kitchen","ดู / พิมพ์ซ้ำใบครัว"],["customer","ดู / พิมพ์สลิปลูกค้า"]]){
    box.append(btn(label,()=>{if(!busy&&loaded&&getToken()&&allowed()?.orderRead)window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:o.id,kind}}));}));
   }
   if(canPay())box.append(btn("รับชำระเงิน",()=>goPay({orderId:o.id})));
    if(canCancelOrder()) {const cancel=btn("ยกเลิกออเดอร์",()=>openCancelOrder(o));cancel.className="wana-danger";box.append(cancel);}
   outOrders.append(box);
  }
 }
 function renderMenu(){
  const out=$("posMenu");out.replaceChildren();const search=$("posSearch").value.trim().toLocaleLowerCase("th"), parent=$("posCategory").value, sub=$("posSubcategory").value;
  const available=items.filter(i=>{
   const category=categories.find(c=>c.id===i.category_id);
   return activeCategory(category)&&stations.some(s=>s.id===(i.station_id||category.station_id)&&s.active)&&(!parent||category.id===parent||category.parent_id===parent)&&(!sub||category?.id===sub)&&i.name.toLocaleLowerCase("th").includes(search);
  });
  for(const i of available){
   const card=make("article");const ready=sellable(i);card.className="wana-pos-product"+(ready?"":" wana-product-unavailable");
   const detail=btn(i.name+" · "+cash(cents(i.price)),()=>groups.some(g=>g.menu_item_id===i.id)?choose(i):quickAdd(i));
   detail.className="wana-product-name";
   const actions=make("div");actions.className="wana-product-actions";
   const count=make("span");count.dataset.menuCount=i.id;
   const plus=btn("+1",()=>quickAdd(i));plus.className="wana-product-plus";plus.setAttribute("aria-label","เพิ่ม "+i.name+" หนึ่งรายการ");
   actions.append(count,plus);
   if(groups.some(g=>g.menu_item_id===i.id)){const more=btn("ตัวเลือก",()=>choose(i));more.className="wana-product-options";actions.append(more);}
   const photoPrefix="https://mmichtgmmtcntvashekb.supabase.co/storage/v1/object/public/wana-menu-images/";
   function safePhoto(url){
    if(typeof url!=="string"||!url.startsWith(photoPrefix))return false;
    const p=url.slice(photoPrefix.length).split("/");
    return p.length===2&&/^[0-9a-f-]{36}$/.test(p[0])&&p[1].endsWith(".jpg")&&/^[0-9a-f-]{36}$/.test(p[1].slice(0,-4));
  }
   const photo=window.WanaMenuPhotos?.create(i.image_url,i.name,"wana-product-image");
   if(photo)card.append(photo);
   else if(safePhoto(i.image_url)){
    const img=make("img");img.className="wana-product-image";img.alt=i.name;img.loading="lazy";img.src=i.image_url;img.onerror=()=>{img.hidden=true;};card.append(img);
   }
   if(!ready){
    const badge=make("span","ไม่พร้อมขาย");badge.className="wana-unavailable-badge";card.append(badge);
    for(const b of [detail,...actions.querySelectorAll("button")]){b.dataset.unavailable="true";b.disabled=true;}
   } else for(const b of [detail,...actions.querySelectorAll("button")])b.disabled=busy||!!retry||!loaded;
   card.append(detail,actions);out.append(card);
  }
  updateCounts();
  if(!available.length)out.append(make("p","ไม่พบเมนูที่ตรงกับการค้นหา"));
 }
 function quickAdd(i){
  if(busy||retry||!loaded||!canOrder()||!sellable(i))return;
  if(groups.some(g=>g.menu_item_id===i.id&&g.min_choices>0)){choose(i);return;}
  if(!addLine(i,1,[],[], "",cents(i.price)))return;
  renderCart();sync();
 }
 function addLine(i,qty,option_ids,names,note,unit){
  if(!sellable(items.find(current=>current.id===i?.id))){status("เมนูนี้ยังไม่พร้อมขาย กรุณาโหลดเมนูใหม่");return false;}
  if(!Number.isInteger(qty)||qty<1||qty>99||!Number.isSafeInteger(unit)||unit<0)return false;
  const key=JSON.stringify([...option_ids].sort());
  const existing=cart.find(x=>x.menu_item_id===i.id&&x.note===note&&x.unit===unit&&JSON.stringify([...x.option_ids].sort())===key&&x.quantity+qty<=99);
  if(existing)existing.quantity+=qty;
  else if(cart.length<100)cart.push({menu_item_id:i.id,name:i.name,quantity:qty,option_ids,names,note,unit,expected_unit_total:unit/100});
  else{status("ตะกร้าครบ 100 รายการแล้ว");return false;}
  return true;
 }
 function choose(i){
  if(busy||retry||!loaded||!canOrder()||!sellable(i))return;
  if(item&&!confirm("เปลี่ยนรายการที่กำลังเลือกโดยไม่บันทึกตัวเลือกเดิม?"))return;
  item=i;$("posItemEditor").hidden=false;$("posItemTitle").textContent=i.name;$("posQty").value="1";$("posNote").value="";
  const out=$("posChoices");out.replaceChildren();
  for(const g of groups.filter(g=>g.menu_item_id===i.id)){
   const field=make("fieldset");field.className="menu-card";field.append(make("legend",g.name+" (เลือก "+g.min_choices+"–"+g.max_choices+")"));
   for(const o of opts.filter(o=>o.group_id===g.id&&o.active)){
    const label=make("label");label.className="menu-check";const input=make("input");input.type="checkbox";input.value=o.id;input.dataset.group=g.id;
    input.onchange=()=>{if(input.checked&&field.querySelectorAll("input:checked").length>g.max_choices){if(g.max_choices===1){for(const e of field.querySelectorAll("input:checked"))if(e!==input)e.checked=false;}else input.checked=false;}calc();};
    label.append(input,document.createTextNode(o.name+" (+"+cash(cents(o.price_delta))+")"));field.append(label);
   }
   out.append(field);
  }
  calc();sync();$("posItemEditor").scrollIntoView({block:"nearest",inline:"nearest"});
 }
 function calc(){
  if(!item)return null;const picked=[...$("posChoices").querySelectorAll("input:checked")].map(e=>opts.find(o=>o.id===e.value)).filter(Boolean), qty=Number($("posQty").value),unit=cents(item.price)+picked.reduce((a,o)=>a+cents(o.price_delta),0);
  const errors=groups.filter(g=>g.menu_item_id===item.id).filter(g=>{const count=picked.filter(o=>o.group_id===g.id).length;return count<g.min_choices||count>g.max_choices;}).map(g=>"เลือก "+g.name+" ให้ครบ");
  if(!Number.isInteger(qty)||qty<1||qty>99)errors.push("จำนวนไม่ถูกต้อง");
  $("posPrice").textContent="รวม "+cash(unit*(Number.isInteger(qty)&&qty>0?qty:0));$("posChoiceWarning").textContent=errors.join(" · ");
  return {picked,qty,unit,errors};
 }
 function renderCart(){
  const out=$("posCart");out.replaceChildren();
  cart.forEach((line,index)=>{
   const el=make("article");el.className="menu-card wana-cart-line";
   el.append(make("strong",line.name));
   if(line.names.length)el.append(make("small",line.names.join(" / ")));
   if(loaded&&!sellable(items.find(i=>i.id===line.menu_item_id))){const warning=make("small","เมนูหรือหมวดนี้ปิดขาย กรุณานำออกก่อนบันทึกบิล");warning.className="wana-cart-unavailable";el.append(warning);}
   const controls=make("div");controls.className="wana-cart-controls";
   const minus=btn("−",()=>changeQty(index,-1)),plus=btn("+",()=>changeQty(index,1));
   minus.setAttribute("aria-label","ลดจำนวน "+line.name);plus.setAttribute("aria-label","เพิ่มจำนวน "+line.name);
   plus.dataset.menuAdd=line.menu_item_id;
   controls.append(minus,make("strong",String(line.quantity)),plus,make("span",cash(line.unit*line.quantity)));
   const note=make("textarea");note.rows=1;note.maxLength=300;note.placeholder="หมายเหตุถึงครัว";note.value=line.note;
   note.setAttribute("aria-label","หมายเหตุ "+line.name);note.oninput=()=>{if(!busy&&!retry)line.note=note.value;};
   el.append(controls,note,btn("นำออก",()=>{if(busy||retry)return;cart.splice(index,1);renderCart();sync();}));out.append(el);
  });
  if(!cart.length)out.append(make("p","ยังไม่มีรายการ"));
  $("posTotal").textContent="รวม "+cash(cart.reduce((a,x)=>a+x.unit*x.quantity,0));
  updateCounts();
 }
 function updateCounts(){
  for(const el of $("posMenu").querySelectorAll("[data-menu-count]")){
   const qty=cart.filter(x=>x.menu_item_id===el.dataset.menuCount).reduce((a,x)=>a+x.quantity,0);
   el.textContent=qty?"ในตะกร้า "+qty:"";
  }
  $("posCartJump").textContent="ดูตะกร้า ("+cart.reduce((a,x)=>a+x.quantity,0)+") · "+cash(cart.reduce((a,x)=>a+x.quantity*x.unit,0));
  $("posCartJump").hidden=!cart.length&&!item;
 }
 function changeQty(index,delta){
  if(busy||retry||!loaded||!canOrder())return;
  const line=cart[index];if(!line)return;
  if(delta>0&&!sellable(items.find(i=>i.id===line.menu_item_id))){status("เมนูนี้ยังไม่พร้อมขาย กรุณานำออกหรือโหลดเมนูใหม่");return;}
  const qty=line.quantity+delta;
  if(qty<1)cart.splice(index,1);
  else if(qty<=99)line.quantity=qty;
  else return;
  renderCart();sync();
 }
 async function load(){
  if(!store||!getToken())return;
  const v=++version;busy=true;loaded=false;sync();status("กำลังโหลด...");
  const scope={store_id:"eq."+store}, a=allowed();
  try{
   const [t,o,c,i,s,g,x,payBoard]=await Promise.all([
    a.tableRead?api("dining_tables",{...scope,select:"id,name,seats,active",order:"name.asc"}):[],
    a.orderRead?api("orders",{...scope,select:"id,order_no,table_id,channel,status",status:"in.(open,confirmed)",order:"order_no.desc"}):[],
    a.menuRead?api("menu_categories",{...scope,select:"id,name,active,station_id,parent_id,sort_order",order:"sort_order.asc,name.asc"}):[],
    a.menuRead?api("menu_items",{...scope,archived_at:"is.null",select:"id,name,price,active,category_id,image_url,station_id",order:"name.asc"}):[],
    a.menuRead?api("kitchen_stations",{...scope,select:"id,active"}):[],
    a.menuRead?api("menu_option_groups",{...scope,select:"id,menu_item_id,name,min_choices,max_choices"}):[],
    a.menuRead?api("menu_options",{...scope,select:"id,group_id,name,price_delta,active"}):[],
    a.paymentRead?paymentBoard().catch(()=>null):null
   ]);
   if(v!==version||!getToken())return;
   tables=t;orders=unpaidOrders(o,payBoard);categories=c;items=i;stations=s;groups=g;opts=x;loaded=true;resetTable();resetItem();fillCategories();renderTables();renderMenu();status(a.paymentRead&&!Array.isArray(payBoard)?"โหลดบิลแล้ว แต่ตรวจสถานะชำระไม่สำเร็จ กรุณาโหลดใหม่":"โหลดข้อมูลจริงแล้ว");
  }catch{if(v===version){tables=[];orders=[];categories=[];items=[];stations=[];groups=[];opts=[];fillCategories();renderTables();renderMenu();status("โหลดข้อมูลไม่สำเร็จ");}}
  finally{if(v===version){busy=false;renderCart();sync();}}
 }
 function closeCancelOrder(){const d=$("posCancelOrderDialog");if(d.open)d.close();cancelTarget=null;$("posCancelOrderReason").value="";}
 function openCancelOrder(o){
  if(busy||retry||!loaded||!canCancelOrder())return;
  cancelTarget=o;$("posCancelOrderDescription").textContent="ยกเลิกบิล #"+o.order_no+"? ระบบจะเก็บประวัติและเหตุผลการยกเลิกไว้";$("posCancelOrderReason").value="";
  $("posCancelOrderDialog").showModal();$("posCancelOrderReason").focus();sync();
 }
 $("posCancelOrderClose").onclick=()=>{if(!busy)closeCancelOrder();};
 $("posCancelOrderDialog").addEventListener("cancel",e=>{e.preventDefault();if(!busy)closeCancelOrder();});
 $("posCancelOrderForm").onsubmit=async e=>{
  e.preventDefault();if(busy||retry||!loaded||!canCancelOrder()||!cancelTarget||!getToken())return;
  const reason=$("posCancelOrderReason").value.trim(), target=cancelTarget;
  if(!reason||reason.length>300){status("กรุณาระบุเหตุผล 1–300 ตัวอักษร");return;}
  const v=version;busy=true;sync();status("กำลังยกเลิกออเดอร์...");
  try{
   const result=await request("/rest/v1/rpc/wana_cancel_order",{method:"POST",token:getToken(),body:{p_store:store,p_order:target.id,p_reason:reason},signal:AbortSignal.timeout(20000)});
   if(v!==version||!getToken())return;if(result?.id!==target.id||result.status!=="cancelled")throw Error();
   closeCancelOrder();orders=orders.filter(o=>o.id!==target.id);renderTables();await load();
   if(v+1===version)status("ยกเลิกออเดอร์ #"+target.order_no+" แล้ว · เก็บประวัติและเหตุผลไว้");
  }catch(err){if(v===version){closeCancelOrder();status(err?.status===403||err?.status===401?"ไม่มีสิทธิ์ยกเลิกออเดอร์":"ยังยืนยันการยกเลิกไม่ได้: ตรวจสอบว่าบิลยังเปิดอยู่และไม่มีรายการรับชำระเงิน แล้วโหลดข้อมูลใหม่");}}
  finally{if(v===version){busy=false;sync();}}
 };
 async function refreshAvailability(){
  if(review.open||editDialog.open||refreshing||busy||retry||item||!loaded||!canOrder()||!getToken()||document.hidden||$("dashboard")?.dataset.view!=="sale"||document.activeElement?.matches("#posCart textarea"))return;
  const v=version,scope={store_id:"eq."+store};
  refreshing=true;
  try{
   const [c,i,s,g,x]=await Promise.all([
    api("menu_categories",{...scope,select:"id,name,active,station_id,parent_id,sort_order",order:"sort_order.asc,name.asc"}),
    api("menu_items",{...scope,archived_at:"is.null",select:"id,name,price,active,category_id,image_url,station_id",order:"name.asc"}),
    api("kitchen_stations",{...scope,select:"id,active"}),
    api("menu_option_groups",{...scope,select:"id,menu_item_id,name,min_choices,max_choices"}),
    api("menu_options",{...scope,select:"id,group_id,name,price_delta,active"})
   ]);
   if(v!==version||busy||retry||item||!getToken()||document.activeElement?.matches("#posCart textarea"))return;
   if(JSON.stringify([c,i,s,g,x])!==JSON.stringify([categories,items,stations,groups,opts])){
    categories=c;items=i;stations=s;groups=g;opts=x;fillCategories();renderMenu();renderCart();sync();
   }
  }catch{}finally{refreshing=false;}
 }
 $("posTableForm").onsubmit=async e=>{
  e.preventDefault();if(!canTable()||busy||!loaded||retry)return;
  const name=$("posTableName").value.trim(),raw=$("posSeats").value,seats=raw?Number(raw):null,active=$("posTableActive").checked;
  if(!name||seats!==null&&(!Number.isInteger(seats)||seats<1||seats>100)){status("ตรวจสอบชื่อโต๊ะและจำนวนที่นั่ง");return;}
  if(!active&&orders.some(o=>o.table_id===edit)){status("โต๊ะมีบิลเปิดอยู่ กรุณาปิดบิลก่อน");return;}
  const v=version;busy=true;sync();
  try{const result=edit?await api("dining_tables",{id:"eq."+edit,store_id:"eq."+store},"PATCH",{name,seats,active}):await api("dining_tables",{},"POST",{store_id:store,name,seats,active});if(v!==version)return;if(result?.length!==1)throw Error();await load();}
  catch{if(v===version)status("ยังยืนยันการบันทึกโต๊ะไม่ได้ กรุณาโหลดข้อมูลใหม่");}
  finally{if(v===version){busy=false;sync();}}
 };
 $("posTableCancel").onclick=()=>{resetTable();showTableTab("monitor");};$("posSearch").oninput=renderMenu;$("posCategory").onchange=()=>{fillSubcategories(true);renderMenu();sync();};$("posSubcategory").onchange=renderMenu;$("posQty").oninput=calc;$("posChannel").onchange=sync;
 $("posDineIn").onclick=()=>contextChange("dine_in",$("posTable").value);
 $("posTakeaway").onclick=()=>contextChange("takeaway","");
 $("posChooseTable").onclick=()=>{if(busy||retry||!loaded||!canOrder()||$("posChannel").value!=="dine_in")return;renderTablePicker();const d=$("posTableDialog");if(!d.open)d.showModal();};
 $("posTableClose").onclick=closeTables;
 $("posCartJump").onclick=()=>($("posItemEditor").hidden?$("posCart").parentElement:$("posItemEditor")).scrollIntoView({block:"start"});
 $("posItemCancel").onclick=()=>{if(!busy&&!retry){resetItem();renderCart();sync();}};
 $("posAdd").onclick=()=>{if(busy||retry||!loaded||!canOrder())return;const c=calc();if(!c||c.errors.length)return;if(!addLine(item,c.qty,c.picked.map(o=>o.id),c.picked.map(o=>o.name),$("posNote").value.trim(),c.unit))return;resetItem();renderCart();sync();};
 $("posDiscard").onclick=()=>{if(!retry&&!busy&&confirm("ล้างรายการที่ยังไม่ได้บันทึก?")){cart=[];resetItem();renderCart();sync();}};
 $("posAutoPrint").checked=window.WanaPrintConnect?.autoPrintEnabled?.()??true;
 $("posAutoPrint").onchange=()=>{if(!window.WanaPrintConnect?.setAutoPrintEnabled?.($("posAutoPrint").checked)){status("บันทึกการตั้งค่าพิมพ์ไม่สำเร็จ");$("posAutoPrint").checked=window.WanaPrintConnect?.autoPrintEnabled?.()??true;}};
 const review=$("posReviewSale");
 function closeSaleReview(){review.close();$("posReviewOK").onclick=null}
 $("posReviewBack").onclick=closeSaleReview;
 async function submit(confirmed=null){
  if(busy||!loaded||!canOrder()||!getToken())return;
  if(!retry){
   const target=appendTarget,channel=target?.channel||$("posChannel").value,table=target?.table_id||(channel==="dine_in"?$("posTable").value:null);
   if(item){status("กรุณาเพิ่มหรือยกเลิกรายการที่กำลังเลือกก่อน");return;}
   if(!cart.length)return;
   if(target?.needsReload){status("กรุณาโหลดบิลล่าสุดก่อนบันทึกเพิ่ม");return;}
   if(!target&&channel==="dine_in"&&!tables.some(t=>t.id===table&&t.active)){status("กรุณาเลือกโต๊ะแล้วกดบันทึกอีกครั้ง");$("posChooseTable").click();return;}
   if(cart.some(line=>!sellable(items.find(i=>i.id===line.menu_item_id)))){status("มีรายการที่ปิดขายอยู่ในตะกร้า กรุณานำออกหรือโหลดเมนูใหม่ก่อนบันทึก");return;}
   const snapshot=JSON.stringify([version,store,target?.id,target?.revision,channel,table,cart]);
   if(!confirmed){
    const action=target?"บันทึกเพิ่มในบิล #"+target.order_no:"บันทึกออเดอร์";
    $("posReviewTitle").textContent=action;
    const location=channel==="dine_in"?"โต๊ะ "+(tables.find(t=>t.id===table)?.name||"เดิม"):channel==="delivery"?"จัดส่ง":"กลับบ้าน";
    $("posReviewSummary").textContent=location+" · "+cart.reduce((sum,x)=>sum+x.quantity,0)+" รายการ"+(target?"ที่เพิ่ม":"")+" · "+cash(cart.reduce((sum,x)=>sum+x.unit*x.quantity,0));
    $("posReviewOK").textContent="ยืนยัน"+action;
    $("posReviewOK").onclick=()=>{closeSaleReview();return submit(snapshot);};
    if(!review.open)review.showModal();return;
   }
   if(confirmed!==snapshot){status("รายการเปลี่ยนแล้ว กรุณาตรวจตะกร้าและบันทึกอีกครั้ง");return;}
   const lines=cart.map(({menu_item_id,quantity,option_ids,note,expected_unit_total})=>({menu_item_id,quantity,option_ids,note,expected_unit_total}));
   retry={mode:target?"append":"create",autoPrint:$("posAutoPrint").checked,body:target?
    {p_store:store,p_order:target.id,p_request:crypto.randomUUID(),p_expected_revision:target.revision,p_updates:[],p_additions:lines}:
    {p_store:store,p_request:crypto.randomUUID(),p_table:table,p_channel:channel,p_lines:lines}};
  }
  const v=version,pending=retry,savedStore=store;busy=true;sync();status(pending.mode==="append"?"กำลังบันทึกเพิ่มในบิลเดิม...":"กำลังบันทึกบิล...");
  try{
   const result=await orderRpc(pending.mode==="append"?"wana_edit_order_items":"wana_create_counter_order",pending.body);
   if(v!==version||!getToken()||store!==savedStore)return;
   if(result?.id!==(pending.mode==="append"?pending.body.p_order:pending.body.p_request)||!Number.isFinite(Number(result.total)))throw Error("Invalid saved order");
   if(pending.mode==="append"&&(!Array.isArray(result.added_item_ids)||typeof result.revision!=="string"))throw Error("Invalid appended order");
   retry=null;appendTarget=null;cart=[];resetItem();renderCart();
   let dispatchFailed=false,newIds=null;
   if(pending.mode==="append")newIds=result.added_item_ids;
   else{
    try{
     const dispatch=await orderRpc("wana_dispatch_order",{p_store:savedStore,p_order:result.id});
     newIds=window.WanaPrintConnect?.dispatchItemIds?.(dispatch,result.id)??null;
     if(newIds===null)dispatchFailed=true;
    }catch{dispatchFailed=true;}
   }
   if(v!==version||!getToken()||store!==savedStore)return;
   if(!dispatchFailed&&Array.isArray(newIds)&&newIds.length&&pending.autoPrint&&allowed()?.orderRead)window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:savedStore,orderId:result.id,kind:"kitchen",itemIds:newIds,auto:true}}));
   window.dispatchEvent(new CustomEvent("wana:order-changed",{detail:{storeId:savedStore,orderId:result.id}}));
   await load();
   if(v+1!==version||!getToken()||store!==savedStore)return;
   const saved=(pending.mode==="append"?"บันทึกเพิ่มในบิล #":"บันทึกบิล #")+result.order_no+" แล้ว · ยอดบิล "+cash(cents(result.total));
   status(saved+(dispatchFailed?" · ยังเตรียมใบครัวไม่ได้ เปิดบิลเพื่อตรวจและพิมพ์ซ้ำ":""));
  }catch(error){if(v===version){
   if([400,401,403,404,409,422].includes(error?.status)){
    retry=null;
    if(appendTarget){appendTarget.needsReload=true;status("บิล ราคา หรือสิทธิ์เปลี่ยนแปลง กรุณากดโหลดบิลล่าสุดก่อนบันทึกเพิ่มอีกครั้ง รายการในตะกร้ายังอยู่");}
    else status("บันทึกไม่สำเร็จ กรุณาโหลดเมนูใหม่และตรวจราคา / ตัวเลือก ก่อนลองอีกครั้ง");
   }else status("ยังไม่ทราบผลบันทึก กรุณากดตรวจสอบ / ลองบันทึกเดิมอีกครั้ง เพื่อป้องกันรายการซ้ำ");
  }}finally{if(v===version){busy=false;sync();}}
 }
 $("posSubmit").onclick=()=>void submit();
 $("posReload").onclick=()=>{if(!busy&&!retry)void load();};
 window.addEventListener("wana:payment-saved",e=>{
  if(e.detail?.storeId!==store)return;
  if(appendTarget){appendTarget.needsReload=true;sync();status("มีการรับชำระในร้าน กรุณาโหลดบิลล่าสุดก่อนเพิ่มรายการ");}
  if(editSnapshot){editSnapshot.can_edit=false;syncBillEditor();editStatus("มีการรับชำระ กรุณาโหลดบิลล่าสุดก่อนแก้รายการ การแก้ไขที่ค้างยังไม่ได้บันทึก");}
  if(!busy&&!retry&&!cart.length&&!item)void load();
 });
 window.addEventListener("wana:tables-open",()=>{if(!busy&&!retry&&!cart.length&&!item&&loaded)void load();});
 $("posStore").onchange=()=>{if(!busy&&!cart.length&&!retry&&!appendTarget&&!editBusy&&!editRequest){closeBillEditor(true);closeDetails();store=$("posStore").value;void load();}};
 function clear(){
  closeDetails();closeBillEditor(true);closeSaleReview();clearInterval(availabilityTimer);availabilityTimer=null;closeTables();closeCancelOrder();version++;busy=false;loaded=false;refreshing=false;stores=[];store="";tables=[];orders=[];categories=[];items=[];stations=[];groups=[];opts=[];cart=[];retry=null;appendTarget=null;tableTab="monitor";resetTable();resetItem();
  for(const id of ["posTables","posMenu","posCart","posOpenOrders","posStore","posTable","posCategory","posSubcategory"])$(id).replaceChildren();
  $("posSubcategoryFilter").hidden=true;$("posSearch").value="";$("posTotal").textContent="";$("posCartJump").hidden=true;$("posChannel").value="dine_in";syncContext();status("");root.hidden=true;
 }
 function open(list){
  clear();stores=list.filter(s=>s.tableRead||s.orderRead);fill($("posStore"),stores);store=stores[0]?.id||"";root.hidden=!store;
  if(store){void load();availabilityTimer=setInterval(()=>void refreshAvailability(),30000);}
 }
 function refreshStores(list){
  const next=list.filter(s=>s.tableRead||s.orderRead);
  if(!next.some(s=>s.id===store)){open(list);return;}
  stores=next;fill($("posStore"),stores);$("posStore").value=store;sync();syncBillEditor();
 }
 return {open,clear,refreshStores};
};
