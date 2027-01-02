"use strict";
window.createWanaPayments=function({request,getToken}){
 const root=document.getElementById("paymentPanel"),$=id=>document.getElementById(id);
 root.innerHTML=`<hr><h2>แคชเชียร์และชำระเงิน</h2><p class="note">บันทึกตามหลักฐานที่ตรวจสอบแล้ว · ไทยช่วยไทยบันทึกด้วยตนเอง ไม่ได้เชื่อมระบบภาครัฐหรือธนาคาร</p>
 <label for="payStore">ร้าน / สาขา</label><select id="payStore"></select><p id="payStatus" role="status" aria-live="polite"></p><button id="payReload" type="button">โหลดบิลล่าสุด</button>
 <section class="menu-card"><h3>QR PromptPay ของร้าน</h3><p id="ppState">ยังไม่ได้โหลดการตั้งค่า</p>
 <form id="ppForm" hidden><label for="ppType">ประเภทบัญชีรับเงินที่ผูก PromptPay</label><select id="ppType"><option value="mobile">เบอร์มือถือร้าน</option><option value="tax_id">เลขผู้เสียภาษี / เลขนิติบุคคล</option></select>
 <label for="ppRecipient">หมายเลข PromptPay</label><input id="ppRecipient" inputmode="numeric" maxlength="13" autocomplete="off" required>
 <label for="ppName">ชื่อบัญชีรับเงินของร้าน</label><input id="ppName" maxlength="150" required>
 <label class="menu-check"><input id="ppEnabled" type="checkbox">เปิดใช้งาน QR ตามยอดชำระ</label>
 <label class="menu-check"><input id="ppVerified" type="checkbox" required>ตรวจสอบว่าหมายเลขนี้ผูกกับบัญชีร้านถูกต้องแล้ว</label>
 <button type="submit" id="ppSave">บันทึกการตั้งค่า</button></form></section>
 <section id="payCashierArea" data-area="cashier">
 <div class="wana-subtabs" role="tablist" aria-label="แคชเชียร์"><button id="payReceiveTab" type="button" role="tab" aria-controls="payCashierContent" aria-selected="true">รับชำระเงิน</button><button id="payHistoryTab" type="button" role="tab" aria-controls="payCashierContent" aria-selected="false" tabindex="-1">ประวัติชำระเงิน</button></div>
 <select id="payBillMode" hidden aria-hidden="true" tabindex="-1"><option value="unpaid">บิลค้างชำระ</option><option value="paid">บิลปิดการชำระแล้ว (ดู / พิมพ์)</option></select>
 <div id="payCashierContent" class="wana-subtab-panel" role="tabpanel" aria-labelledby="payReceiveTab">
 <p id="payHistoryNote" class="note" hidden>บิลที่ปิดวันนี้ และบิลที่รับชำระครบ · ประวัติวันก่อนดูได้ในรายงาน</p><label for="payBillFilter">เลือกโต๊ะ / บิลกลับบ้าน</label><select id="payBillFilter"><option value="">ทุกโต๊ะ / ทุกบิล</option></select><div id="payBills" class="menu-layout"></div>
 <section id="payEditor" class="menu-card" hidden><h3 id="payTitle"></h3><p id="payDue"></p>
 <button id="payDiscountToggle" type="button" aria-controls="payDiscount" aria-expanded="false">+ ส่วนลดทั้งบิล</button>
 <section id="payDiscount" class="menu-card" hidden><p id="payBillTotals"></p>
 <label for="payDiscountType">รูปแบบส่วนลด</label><select id="payDiscountType"><option value="baht">ลดเป็นจำนวนบาท</option><option value="percent">ลดเป็นเปอร์เซ็นต์</option></select>
 <label id="payDiscountValueLabel" for="payDiscountValue">ส่วนลด (บาท)</label><input id="payDiscountValue" type="number" min="0" step="0.01" inputmode="decimal" value="0" autocomplete="off">
 <p id="payDiscountPreview" aria-live="polite"></p><p id="payDiscountStatus" role="status" aria-live="polite"></p><button id="payDiscountApply" type="button">ใช้ส่วนลด</button><button id="payDiscountDiscard" type="button" hidden>ยกเลิกการแก้ไขส่วนลด</button></section>
 <div id="payLines"></div>
 <button id="payAdd" type="button">เพิ่มช่องทางชำระ</button><p id="paySum"></p><p id="payError" role="status"></p>
 <p id="payCheckNote" class="note">ตรวจยอดเงินที่ได้รับจริงหรือหลักฐานการโอนก่อนกดบันทึกรับชำระ</p>
 <button id="paySubmit" type="button">บันทึกรับชำระ</button><button id="payZeroSubmit" type="button" hidden>ยืนยันปิดบิลยอด 0 บาท</button><button id="payCancel" type="button">ยกเลิก</button>
 </section></div></section>
 <dialog id="cashDialog" aria-labelledby="cashTitle"><div class="bar"><h3 id="cashTitle">รับเงินสด</h3><button id="cashClose" type="button">ปิด</button></div>
 <p id="cashBill"></p><p id="cashDue"></p><label for="cashReceived">เงินสดที่ลูกค้าให้ (บาท)</label><input id="cashReceived" type="number" min="0.01" step="0.01" inputmode="decimal" autocomplete="off">
 <p id="cashChange" role="status" aria-live="polite">เงินทอน —</p><p id="cashError" role="status"></p>
 <p class="note">ระบบบันทึกเฉพาะยอดชำระในบิล ส่วนที่รับเกินเป็นเงินทอน</p><button id="cashApply" type="button">ยืนยันยอดเงินสด</button></dialog>`;
 const labels={cash:"เงินสด",transfer:"เงินโอน",qr:"เงินโอน",card:"บัตร",other:"อื่น ๆ",thai_chuai_thai_customer:"ไทยช่วยไทย — ลูกค้าจ่ายผ่านโครงการ",thai_chuai_thai_support:"ไทยช่วยไทย — ยอดสนับสนุนรอรับเงิน"};
 const methods=["cash","transfer","thai_chuai_thai_customer","thai_chuai_thai_support"];
 const referenceRequired=method=>method==="thai_chuai_thai_customer"||method==="thai_chuai_thai_support";
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b;};
 const money=n=>(n/100).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท";
 const cents=n=>Math.round(Number(n)*100);
 const isClosed=b=>b?.status==="completed"||b?.status==="closed";
 const zeroOpen=b=>cents(b.total)===0&&b.can_close&&!isClosed(b)&&b.status!=="cancelled";
 const canReceive=b=>!!b&&(b.orders||[b]).every(o=>!isClosed(o)&&o.status!=="cancelled")&&(cents(b.remaining)>0||(b.orders||[b]).every(zeroOpen));
 function visibleBills(rows,mode){return rows.filter(b=>mode==="paid"?(isClosed(b)||cents(b.total)>0&&cents(b.remaining)===0):(cents(b.remaining)>0||zeroOpen(b)));}
 function grouped(rows){
  const buckets=new Map();
  for(const b of rows){
   const table=b.channel==="dine_in"&&b.table_id;
   const key=table?"table:"+b.table_id:"order:"+b.id;
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(b);
  }
  return [...buckets.entries()].map(([key,orders])=>{
   if(orders.length===1&&!key.startsWith("table:"))return orders[0];
   const first=orders[0],sum=k=>orders.reduce((a,b)=>a+cents(b[k]),0)/100;
   return {id:key,table_id:first.table_id,table_name:first.table_name,channel:first.channel,order_no:orders.map(b=>b.order_no).join(", #"),orders,subtotal:orders.reduce((n,o)=>n+billSubtotal(o),0)/100,discount:orders.reduce((n,o)=>n+cents(o.discount||0),0)/100,total:sum("total"),paid:sum("paid"),received:sum("received"),remaining:sum("remaining")};
  });
 }
 function subsetGroup(b,ids){if(!b?.orders)return null;const chosen=b.orders.filter(o=>ids.has(o.id));if(!chosen.length||chosen.length!==ids.size)return null;const sum=k=>chosen.reduce((a,o)=>a+cents(o[k]),0)/100;return {...b,id:b.id+":selected",subset:true,orders:chosen,order_no:chosen.map(o=>o.order_no).join(", #"),subtotal:chosen.reduce((n,o)=>n+billSubtotal(o),0)/100,discount:chosen.reduce((n,o)=>n+cents(o.discount||0),0)/100,total:sum("total"),paid:sum("paid"),received:sum("received"),remaining:sum("remaining")};}
 function billSubtotal(b){return cents(b?.subtotal??(Number(b?.total||0)+Number(b?.discount||0)));}
 const selectedOrders=()=>selected?.orders|| (selected?[selected]:[]);
 const billName=b=>b.orders?((b.table_name||"โต๊ะ")+(b.subset?" · บิล #"+b.order_no:"")):"บิล #"+b.order_no+(b.channel==="dine_in"&&b.table_name?" · "+b.table_name:"");
 function sameBalance(a,b){
  if(!a||!b||cents(a.remaining)!==cents(b.remaining))return false;
  if(!a.orders)return !b.orders&&(!a.revision||a.revision===b.revision);
  const snap=x=>x.orders.map(o=>o.id+":"+cents(o.remaining)+":"+(o.revision||"")).sort().join("|");
  return !!b.orders&&snap(a)===snap(b);
 }
 function tablePlan(b,lines){
  const ordered=[...b.orders].sort((a,b)=>String(a.order_no).localeCompare(String(b.order_no),undefined,{numeric:true}));
  const targets=ordered.filter(o=>cents(o.remaining)>0).map(o=>({order_id:o.id,due:cents(o.remaining),lines:[]}));
  let idx=0;
  for(const line of lines){
   let left=cents(line.amount),change=line.method==="cash"?cents(line.cash_received)-left:0;
   while(left>0){
    const t=targets[idx];if(!t)throw Error("ยอดเกินบิล");
    const amount=Math.min(t.due,left);left-=amount;t.due-=amount;
    const part={method:line.method,amount:(amount/100).toFixed(2),reference:line.reference};
    if(line.method==="cash")part.cash_received=((amount+(left===0?change:0))/100).toFixed(2);
    t.lines.push(part);if(t.due===0)idx++;
   }
  }
  if(targets.some(t=>t.due!==0))throw Error("ยอดไม่ครบ");
  return ordered.map(o=>{const lines=targets.find(t=>t.order_id===o.id)?.lines||[],entry={order_id:o.id,lines};if(o.revision){entry.expected_revision=o.revision;if(lines[0])lines[0].expected_revision=o.revision;}return entry;});
 }
 let stores=[],store="",bills=[],selected=null,busy=false,loaded=false,version=0,retry=null,pp=null,cashRow=null,discountRetry=null,discountSaved=null,discountUncertain=false;
 const tenders=new Map();
 const canWrite=()=>!!stores.find(x=>x.id===store)?.write;
 const status=t=>$("payStatus").textContent=t;
 function zeroSelection(){return !!selected&&cents(selected.total)===0&&cents(selected.remaining)===0&&selectedOrders().every(zeroOpen);}
 function discountAvailable(){return !!selected&&canWrite()&&selectedOrders().every(o=>o.revision&&!isClosed(o)&&o.status!=="cancelled"&&o.can_discount!==false&&cents(o.paid||0)===0&&!o.has_payment&&!(o.payments||[]).some(p=>p.status==="pending"||p.status==="confirmed"));}
 function discountDraft(){
  const type=$("payDiscountType").value,raw=$("payDiscountValue").value.trim(),subtotal=billSubtotal(selected);
  if(!["baht","percent"].includes(type)||!/^\d{1,8}(\.\d{1,2})?$/.test(raw))return {error:"กรอกส่วนลดตั้งแต่ 0 และทศนิยมไม่เกิน 2 ตำแหน่ง"};
  const value=cents(raw);if(!Number.isSafeInteger(value)||type==="percent"&&value>10000)return {error:"ส่วนลดเปอร์เซ็นต์ต้องอยู่ระหว่าง 0 ถึง 100"};
  const discount=type==="baht"?value:Math.round(subtotal*value/10000);
  if(!Number.isSafeInteger(discount)||discount<0||discount>subtotal)return {error:"ส่วนลดต้องไม่เกินยอดรวมก่อนลด"};
  return {type,value,raw:(value/100).toFixed(2),subtotal,discount,total:subtotal-discount};
 }
 function discountDirty(){const d=discountDraft();return !!selected&&!!discountSaved&&(!!d.error||d.type!==discountSaved.type||d.value!==discountSaved.value);}
 function discountBlocked(){return !!discountRetry||discountUncertain||discountDirty();}
 function setDiscountInputs(applied){
  const discount=cents(selected?.discount||0);
  $("payDiscountType").value=applied?.type||"baht";$("payDiscountValue").value=((applied?.value??discount)/100).toFixed(2);
  discountSaved={type:applied?.type||"baht",value:applied?.value??discount};discountRetry=null;discountUncertain=false;
 }
 function showDiscount(open){$("payDiscount").hidden=!open;$("payDiscountToggle").setAttribute("aria-expanded",String(open));}
 function renderDiscount(){
  const available=discountAvailable(),draft=discountDraft(),dirty=discountDirty(),locked=busy||!!retry||!!discountRetry||discountUncertain||!loaded||!available;
  if(selected&&discountBlocked())showDiscount(true);
  const applied=cents(selected?.discount||0),open=!$("payDiscount").hidden;
  $("payDiscountToggle").textContent=open?"ซ่อนส่วนลด":applied>0?"แก้ส่วนลด · "+money(applied):"+ ส่วนลดทั้งบิล";
  $("payDiscountToggle").disabled=busy||!!retry||discountBlocked();
  $("payDiscountDiscard").hidden=!dirty||!!discountRetry||discountUncertain;
  $("payDiscountDiscard").disabled=busy||!!retry;
  $("payBillTotals").textContent=selected?"ยอดก่อนลด "+money(billSubtotal(selected))+" · ส่วนลดที่บันทึก "+money(cents(selected.discount||0))+" · ยอดสุทธิ "+money(cents(selected.total)):"";
  $("payDiscountValueLabel").textContent=$("payDiscountType").value==="percent"?"ส่วนลด (%)":"ส่วนลด (บาท)";
  $("payDiscountValue").max=$("payDiscountType").value==="percent"?"100":(billSubtotal(selected)/100).toFixed(2);
  $("payDiscountType").disabled=locked;$("payDiscountValue").disabled=locked;
  $("payDiscountPreview").textContent=selected?(draft.error||"ส่วนลด "+money(draft.discount)+" · ยอดสุทธิ "+money(draft.total)):"";
  $("payDiscountStatus").textContent=!selected?"":discountRetry?"ยังไม่ทราบผลบันทึก กรุณาตรวจสอบรายการเดิมก่อนรับเงิน":discountUncertain?"ยอดบิลอาจเปลี่ยน กรุณาโหลดบิลล่าสุดก่อนรับชำระ":!available?"แก้ส่วนลดได้ก่อนรับชำระ และต้องโหลดข้อมูลบิลล่าสุด":dirty?"กดใช้ส่วนลดก่อนรับชำระหรือสร้าง QR":"ยอดส่วนลดนี้บันทึกไว้แล้ว · ใส่ 0 เพื่อยกเลิกส่วนลด";
  $("payDiscountApply").textContent=discountRetry?"ตรวจสอบส่วนลดเดิม / ลองอีกครั้ง":"ใช้ส่วนลด";
  $("payDiscountApply").disabled=busy||!!retry||discountUncertain||!loaded||!available||(!discountRetry&&(!dirty||!!draft.error));
 }
 function selectedFrom(rows,previous){
  if(!previous?.orders)return rows.find(o=>o.id===previous?.id)||null;
  const ids=new Set(previous.orders.map(o=>o.id)),group=grouped(rows).find(b=>b.orders&&b.table_id===previous.table_id),chosen=subsetGroup(group,ids);
  return chosen?{...chosen,id:previous.id,subset:!!previous.subset}:null;
 }
 function syncTabs(){
  const history=$("payBillMode").value==="paid";$("payHistoryNote").hidden=!history;
  for(const [id,on] of [["payReceiveTab",!history],["payHistoryTab",history]]){const tab=$(id);tab.setAttribute("aria-selected",String(on));tab.tabIndex=on?0:-1;tab.disabled=busy||!!selected||!!retry||!!discountRetry;}
  $("payCashierContent").setAttribute("aria-labelledby",history?"payHistoryTab":"payReceiveTab");
 }
 async function rpc(name,body){const token=getToken();if(!token)throw Error("No session");return request("/rest/v1/rpc/"+name,{method:"POST",token,body,signal:AbortSignal.timeout(20000)});}
 function fill(el,rows){el.replaceChildren();for(const r of rows){const o=make("option",r.name);o.value=r.id;el.append(o);}}
 function clearQr(){for(const box of $("payLines").querySelectorAll(".pp-code")){box.replaceChildren();box.hidden=true;}}
 function showSettings(cfg){pp=cfg;$("ppForm").hidden=!cfg?.can_configure;$("ppState").textContent=cfg?.enabled?"พร้อมสร้าง QR · บัญชีที่ร้านระบุ: "+cfg.display_name:cfg?.configured?"ปิดใช้งาน QR":"ยังไม่มีบัญชี PromptPay ที่ตั้งค่าไว้";$("ppType").value=cfg?.recipient_type||"mobile";$("ppRecipient").value=cfg?.recipient_id||"";$("ppName").value=cfg?.display_name||"";$("ppEnabled").checked=!!cfg?.enabled;$("ppVerified").checked=false;}
 async function getSettings(){return rpc("wana_promptpay_settings",{p_store:store});}
 $("ppForm").onsubmit=async e=>{e.preventDefault();if(busy||selected||retry||!pp?.can_configure||!$("ppVerified").checked)return;const p_type=$("ppType").value,p_recipient=$("ppRecipient").value.replace(/\s|-/g,""),p_name=$("ppName").value.trim(),p_enabled=$("ppEnabled").checked;if(!p_name||!(p_type==="mobile"?/^0[0-9]{9}$/:/^[0-9]{13}$/).test(p_recipient)){status("ตรวจสอบประเภทและหมายเลข PromptPay");return;}if(!confirm("ยืนยันบัญชีรับเงินของร้าน "+p_name+" และหมายเลขลงท้าย "+p_recipient.slice(-4)+" ?"))return;const v=version;busy=true;sync();try{await rpc("wana_set_promptpay_settings",{p_store:store,p_type,p_recipient,p_name,p_enabled});if(v!==version)return;const cfg=await getSettings();if(v!==version)return;showSettings(cfg);status("บันทึกการตั้งค่าแล้ว · ตรวจชื่อผู้รับในแอปธนาคารก่อนรับเงินจริง");}catch{if(v===version)status("ไม่สามารถยืนยันการบันทึกได้ กรุณาโหลดใหม่");}finally{if(v===version){busy=false;sync();}}};
 async function showQr(row){if(busy||retry||discountBlocked()||!loaded||!selected||!canWrite())return;const line=getLines()[[...$("payLines").children].indexOf(row)],sum=getLines().reduce((a,l)=>a+cents(l.amount||0),0),amount=cents(line?.amount||0);if(!["transfer","qr"].includes(line?.method)||!/^\d{1,8}(\.\d{1,2})?$/.test(line.amount)||!Number.isSafeInteger(amount)||amount<=0||sum>cents(selected.remaining)){status("ตรวจสอบยอด QR และยอดรวมก่อน");return;}const v=version,id=selected.id;busy=true;clearQr();sync();try{const [cfg,latest]=await Promise.all([getSettings(),rpc("wana_payment_board",{p_store:store})]);if(v!==version||selected?.id!==id)return;const b=selected.subset?selectedFrom(latest,selected):(selected.orders?grouped(visibleBills(latest,"unpaid")):latest).find(x=>x.id===id);if(!sameBalance(selected,b)||sum>cents(b.remaining)){discountUncertain=true;invalidateLines();status("ยอดบิลเปลี่ยน กรุณายกเลิกแล้วโหลดบิลล่าสุด");return;}if(!cfg?.enabled||!cfg.recipient_id){status("กรุณาให้ Owner ตั้งค่าและเปิดใช้งาน PromptPay ก่อน");return;}const box=row.querySelector(".pp-code"),canvas=make("canvas");canvas.style.maxWidth="100%";canvas.style.height="auto";canvas.setAttribute("aria-label","QR PromptPay ยอด "+money(amount));window.WanaPromptPay.render(canvas,window.WanaPromptPay.payload(cfg.recipient_type,cfg.recipient_id,amount));box.replaceChildren(make("h3",money(amount)),make("p","บัญชีที่ร้านระบุ: "+cfg.display_name+" · ลงท้าย "+cfg.recipient_id.slice(-4)),canvas,make("p","ตรวจชื่อผู้รับและยอดในแอปธนาคารก่อนจ่าย · QR นี้ไม่ยืนยันเงินเข้า"));box.hidden=false;status("สร้าง QR แล้ว · ยังไม่ได้รับชำระ");}catch{if(v===version)status("สร้าง QR ไม่สำเร็จ กรุณาลองโหลดใหม่");}finally{if(v===version){busy=false;sync();}}}
 function getLines(){
  return [...$("payLines").children].map(row=>{
   const method=row.dataset.paymentMethod;
   const line={method,amount:row.querySelector("input[type=number]").value,reference:method==="cash"?"":row.querySelector("input[type=text]").value.trim()};
   const tender=tenders.get(row);
   if(line.method==="cash"&&tender)line.cash_received=(tender.received/100).toFixed(2);
   return line;
  });
 }
 function validAmount(raw){return /^\d{1,8}(\.\d{1,2})?$/.test(raw)&&Number.isSafeInteger(cents(raw))&&cents(raw)>0;}
 function calculate(){
  const lines=getLines(),due=cents(selected?.remaining||0);
  const sum=lines.reduce((a,l)=>a+cents(l.amount||0),0);
  const errors=[];
  if(!selected)errors.push("เลือกบิลที่จะรับชำระก่อน");
  if(discountBlocked())errors.push("ยืนยันส่วนลดและยอดสุทธิก่อนรับชำระ");
  if(!lines.length)errors.push("เพิ่มช่องทางชำระอย่างน้อยหนึ่งรายการ");
  lines.forEach((line,index)=>{
   const prefix="ช่องทางที่ "+(index+1)+": ";
   if(!methods.includes(line.method))errors.push(prefix+"เลือกเงินสด เงินโอน หรือช่องทางโครงการ");
   if(!validAmount(line.amount))errors.push(prefix+"กรอกยอดชำระมากกว่า 0 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง");
   if(referenceRequired(line.method)&&!line.reference)errors.push(prefix+"กรอกเลขอ้างอิงสิทธิ์โครงการ");
   if(line.method==="cash"&&validAmount(line.amount)){
    const row=$("payLines").children[index],tender=tenders.get(row);
    if(!tender||tender.allocated!==cents(line.amount)||tender.received<cents(line.amount))errors.push(prefix+"กดรับเงินสดและยืนยันยอดที่ลูกค้าให้ก่อน");
   }
  });
  if(selected?.orders&&Number.isFinite(sum)&&sum!==due)errors.push(selected.subset?"กรุณารับชำระยอดบิลที่เลือกให้ครบ (แบ่งช่องทางได้)":"กรุณารับชำระยอดรวมของโต๊ะให้ครบ (แบ่งช่องทางได้)");
  if(Number.isFinite(sum)&&sum>due)errors.push("ยอดชำระรวมเกินยอดคงเหลือ หากลูกค้าให้เงินสดเกิน ให้กรอกในหน้ารับเงินสดเพื่อคำนวณเงินทอน");
  $("paySum").textContent="ยอดชำระในบิล "+money(Number.isFinite(sum)?sum:0)+" · คงเหลือหลังรับชำระ "+money(Number.isFinite(sum)?due-sum:due);
  $("payError").textContent=errors.join(" · ");
  return errors.length===0;
 }
 function closeCash(){const dialog=$("cashDialog");if(dialog.open)dialog.close();cashRow=null;}
 function invalidateLines(){closeCash();tenders.clear();clearQr();}
 function calculateCash(){
  const amount=cashRow?cashRow.querySelector("input[type=number]").value:"",raw=$("cashReceived").value;
  const allocated=cents(amount||0),received=cents(raw||0);
  const valid=!!cashRow&&$("payLines").contains(cashRow)&&cashRow.dataset.paymentMethod==="cash"&&validAmount(amount)&&validAmount(raw)&&received>=allocated;
  $("cashChange").textContent="เงินทอน "+(valid?money(received-allocated):"—");
  $("cashError").textContent=!raw?"กรอกเงินสดที่ลูกค้าให้":!validAmount(raw)?"กรอกจำนวนเงินมากกว่า 0 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง":received<allocated?"เงินสดที่รับยังไม่พอ ต้องรับอย่างน้อย "+money(allocated):!valid?"ยอดเงินสดเปลี่ยน กรุณาปิดหน้าต่างแล้วเลือกใหม่":"";
  $("cashApply").disabled=busy||!!retry||!loaded||!canWrite()||!valid;
  return valid?{allocated,received}:null;
 }
 function openCash(row){
  if(busy||retry||discountBlocked()||!loaded||!selected||!canWrite()||!$("payLines").contains(row)||row.dataset.paymentMethod!=="cash")return;
  const amount=row.querySelector("input[type=number]").value,sum=getLines().reduce((total,line)=>total+cents(line.amount||0),0);
  if(!validAmount(amount)||sum>cents(selected.remaining)){status("ตรวจยอดชำระในบิลก่อนรับเงินสด ยอดรวมต้องไม่เกินยอดคงเหลือ");return;}
  cashRow=row;$("cashBill").textContent=billName(selected);$("cashDue").textContent="ยอดที่ชำระด้วยเงินสด "+money(cents(amount));
  $("cashReceived").value=tenders.has(row)?(tenders.get(row).received/100).toFixed(2):"";calculateCash();
  const dialog=$("cashDialog");if(!dialog.open)dialog.showModal();$("cashReceived").focus();
 }
 function sync(){
  $("payStore").disabled=busy||!!selected||!!retry;$("payReload").disabled=busy||!!retry||!!discountRetry;$("payBillFilter").disabled=busy||!!selected||!!retry||!loaded;$("payBillMode").disabled=busy||!!selected||!!retry||!loaded;
  for(const el of $("ppForm").querySelectorAll("input,select,button"))el.disabled=busy||!!selected||!!retry;
  for(const row of $("payLines").children){
   const method=row.dataset.paymentMethod,qrBtn=row.querySelector(".pp-button"),cashBtn=row.querySelector(".cash-button"),summary=row.querySelector(".wana-cash-summary"),ref=row.querySelector("input[type=text]"),tender=tenders.get(row);
   for(const option of row.querySelectorAll("button[data-payment-method]")){const active=option.dataset.paymentMethod===method;option.classList.toggle("active",active);option.setAttribute("aria-pressed",String(active));}
   if(qrBtn)qrBtn.hidden=method!=="transfer";
   if(cashBtn)cashBtn.hidden=method!=="cash";
   if(summary){summary.hidden=method!=="cash";summary.textContent=tender?"รับเงินสด "+money(tender.received)+" · เงินทอน "+money(tender.received-tender.allocated):"ยังไม่ได้ยืนยันเงินสดที่ลูกค้าให้";}
   if(ref){ref.hidden=method==="cash";ref.required=referenceRequired(method);ref.placeholder=referenceRequired(method)?"เลขอ้างอิงสิทธิ์โครงการ (บังคับ)":"เลขอ้างอิงการโอน (ไม่บังคับ)";}
  }
  for(const el of $("payBills").querySelectorAll("button,input"))el.disabled=busy||!!selected||!loaded||(el.dataset.selectionAction==="yes"&&el.dataset.selectionReady!=="yes");
  for(const el of $("payLines").querySelectorAll("input,select,button"))el.disabled=busy||!!retry||discountBlocked();
  $("payAdd").disabled=busy||!!retry||discountBlocked()||$("payLines").children.length>=20;
  $("payCancel").disabled=busy||!!retry||!!discountRetry;
  const valid=calculate();
  $("paySubmit").disabled=busy||discountBlocked()||!canWrite()||!loaded||(!retry&&!valid);
  $("paySubmit").textContent=retry?"ตรวจสอบรายการเดิม / ลองอีกครั้ง":"บันทึกรับชำระ";
  if(selected&&!busy&&!retry){
   if(!loaded)$("payError").textContent="รอโหลดบิลให้สำเร็จก่อนรับชำระ";
   else if(!canWrite())$("payError").textContent="บัญชีนี้ไม่มีสิทธิ์บันทึกรับชำระ";
   
  }
  $("cashReceived").disabled=busy||!!retry;$("cashClose").disabled=busy||!!retry;
  if(cashRow)calculateCash();
  const zero=zeroSelection();$("payLines").hidden=zero;$("payAdd").hidden=zero;$("paySum").hidden=zero;$("payError").hidden=zero;$("payCheckNote").hidden=zero;$("paySubmit").hidden=zero;$("payZeroSubmit").hidden=!zero;$("payZeroSubmit").disabled=busy||discountBlocked()||!loaded||!canWrite();$("payZeroSubmit").textContent=retry?"ตรวจสอบการปิดบิลเดิม / ลองอีกครั้ง":"ยืนยันปิดบิลยอด 0 บาท";
  renderDiscount();syncTabs();
 }
 function reset(){closeCash();tenders.clear();selected=null;retry=null;discountRetry=null;discountSaved=null;discountUncertain=false;showDiscount(false);$("payEditor").hidden=true;$("payLines").replaceChildren();$("paySum").textContent="";$("payError").textContent="";}
 function render(){
  const out=$("payBills");out.replaceChildren();
  const mode=$("payBillMode").value,groups=grouped(visibleBills(bills,mode)),filter=$("payBillFilter"),previous=filter.value;
  const all=make("option","ทุกโต๊ะ / ทุกบิล");all.value="";filter.replaceChildren(all);
  for(const b of groups){const opt=make("option",b.orders?billName(b)+" · "+b.orders.length+" ออเดอร์":billName(b)+" · "+(b.channel==="takeaway"?"กลับบ้าน":b.channel==="delivery"?"จัดส่ง":b.table_name||b.channel));opt.value=b.id;filter.append(opt);}
  filter.value=groups.some(b=>b.id===previous)?previous:"";
  const visible=groups.filter(b=>!filter.value||b.id===filter.value);
  if(!visible.length)out.append(make("p",mode==="paid"?"ไม่มีบิลในประวัติชำระเงิน":"ไม่มีบิลค้างชำระ"));
  for(const b of visible){
   const card=make("article");card.className="menu-card";
   card.append(make("h3",b.orders?billName(b)+" · "+b.orders.length+" ออเดอร์":"#"+b.order_no+" · "+(b.channel==="takeaway"?"กลับบ้าน":b.channel==="delivery"?"จัดส่ง":b.table_name||b.channel)),make("p","ยอดบิล "+money(cents(b.total))),make("p","ยืนยันชำระ "+money(cents(b.paid))+" · รับเงินจริง "+money(cents(b.received))),make("strong","คงเหลือ "+money(cents(b.remaining))));
   if(cents(b.paid)>cents(b.received))card.append(make("p","สิทธิ์โครงการรอเงินเข้า "+money(cents(b.paid)-cents(b.received))));
   for(const p of b.payments||[]){card.append(make("p",(labels[p.method]||p.method)+" · "+money(cents(p.amount))+(p.settlement_status==="awaiting_settlement"?" · รอเงินเข้า":"")+(p.reference?" · อ้างอิง "+p.reference:"")));if(p.method==="cash"&&p.cash_received!==null&&p.cash_received!==undefined&&p.cash_change!==null&&p.cash_change!==undefined)card.append(make("small","รับเงินสด "+money(cents(p.cash_received))+" · เงินทอน "+money(cents(p.cash_change))));}
   if(b.orders){
    card.append(make("p",mode==="paid"?"บิลเหล่านี้ปิดการชำระแล้ว":"ติ๊กเลือกบิลที่ต้องการรวม หรือแยกจ่ายแต่ละออเดอร์"));
    const chosen=new Set(),selectionTotal=make("p","ยังไม่ได้เลือกออเดอร์"),selectionActions=make("div");
    const selectedPay=button("รวมบิลที่เลือก / รับชำระ",()=>{const g=subsetGroup(b,chosen);if(canReceive(g))edit(g);});
    const selectedPrint=button("ดู / พิมพ์บิลที่เลือก",()=>{const g=subsetGroup(b,chosen);if(g)window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:g.orders[0].id,orderIds:g.orders.map(o=>o.id),tableId:g.table_id,kind:"customer"}}));});
    const selectAll=button("เลือกบิลค้างชำระทั้งหมด",()=>{chosen.clear();for(const o of b.orders)if(cents(o.remaining)>0||zeroOpen(o))chosen.add(o.id);for(const el of card.querySelectorAll("input[data-bill-id]"))el.checked=chosen.has(el.dataset.billId);refreshSelection();});
    const clearSelection=button("ล้างที่เลือก",()=>{chosen.clear();for(const el of card.querySelectorAll("input[data-bill-id]"))el.checked=false;refreshSelection();});
    for(const el of [selectedPay,selectedPrint]){el.dataset.selectionAction="yes";el.dataset.selectionReady="no";el.disabled=true;}
    function refreshSelection(){const g=subsetGroup(b,chosen);selectionTotal.textContent=g?"เลือก "+g.orders.length+" บิล · ยอดค้าง "+money(cents(g.remaining)):"ยังไม่ได้เลือกออเดอร์";selectedPay.dataset.selectionReady=canReceive(g)?"yes":"no";selectedPrint.dataset.selectionReady=g?"yes":"no";sync();}
    if(mode!=="paid")selectionActions.append(selectAll);
    selectionActions.append(clearSelection,selectionTotal);
    if(canWrite()&&mode!=="paid")selectionActions.append(selectedPay);
    if(stores.find(s=>s.id===store)?.orderRead)selectionActions.append(selectedPrint);
    card.append(selectionActions);
    if(stores.find(s=>s.id===store)?.orderRead)card.append(button("ดู / พิมพ์บิลรวม",()=>window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:b.orders[0].id,orderIds:b.orders.map(o=>o.id),tableId:b.table_id,kind:"customer"}}))));
    for(const o of b.orders){
     const detail=make("div");detail.className="menu-card";
     if(cents(o.total)>0||zeroOpen(o)||isClosed(o)){const label=make("label"),check=make("input");label.className="menu-check";check.type="checkbox";check.dataset.billId=o.id;check.setAttribute("aria-label","เลือกบิล #"+o.order_no);check.onchange=()=>{if(check.checked)chosen.add(o.id);else chosen.delete(o.id);refreshSelection();};label.append(check,make("span","เลือกบิล #"+o.order_no+" · ยอด "+money(cents(o.total))+" · ค้าง "+money(cents(o.remaining))));detail.append(label);}
     else detail.append(make("p","#"+o.order_no+" · ยอด 0.00 บาท"));
     if(stores.find(s=>s.id===store)?.orderRead)detail.append(button("ดู / พิมพ์บิล #"+o.order_no,()=>window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:o.id,kind:"customer"}}))));
     if(canWrite()&&canReceive(o))detail.append(button(zeroOpen(o)?"ตรวจบิลยอด 0 บาท #"+o.order_no:"แยกจ่ายบิล #"+o.order_no,()=>edit(o)));
     if(cents(o.remaining)===0&&cents(o.total)>0)detail.append(make("p","รับชำระครบแล้ว"));
     if(canWrite()&&o.can_close)detail.append(button("ปิดออเดอร์ #"+o.order_no,()=>{if(confirm("ปิดออเดอร์ #"+o.order_no+" ?"))void closeBill(o);}));
     card.append(detail);
    }
   }else if(stores.find(s=>s.id===store)?.orderRead)card.append(button("ดู / พิมพ์ใบลูกค้า",()=>window.dispatchEvent(new CustomEvent("wana:print-order",{detail:{storeId:store,orderId:b.id,kind:"customer"}}))));
   if(canWrite()&&canReceive(b))card.append(button(cents(b.remaining)===0?"ตรวจบิลยอด 0 บาท":b.orders?"รวมบิล / รับชำระทั้งโต๊ะ":"รับชำระ",()=>edit(b)));
   if(canWrite()&&b.can_close)card.append(button("ปิดบิล",()=>{if(confirm("ปิดบิล #"+b.order_no+" ?"))void closeBill(b);}));
   if(cents(b.remaining)===0&&!b.can_close&&!b.orders)card.append(make("p","ปิดการชำระแล้ว"));
   out.append(card);
  }
 }
 function addLine(method="cash",amount=""){
  if($("payLines").children.length>=20)return;
  const row=make("div");row.className="menu-card";
  row.dataset.paymentMethod=method;
  const choices=make("div");choices.className="wana-channel-buttons";choices.setAttribute("role","group");choices.setAttribute("aria-label","ประเภทการรับชำระ");
  for(const key of methods){const option=button(labels[key],()=>{if(busy||retry||discountBlocked()||row.dataset.paymentMethod===key)return;row.dataset.paymentMethod=key;invalidateLines();sync();});option.dataset.paymentMethod=key;option.classList.toggle("active",key===method);option.setAttribute("aria-pressed",String(key===method));choices.append(option);}
  const amt=make("input");amt.type="number";amt.min="0.01";amt.step="0.01";amt.inputMode="decimal";amt.placeholder="ยอดที่ต้องการชำระในบิล (บาท)";amt.setAttribute("aria-label","ยอดชำระ");amt.value=amount;
  const ref=make("input");ref.type="text";ref.maxLength=150;ref.setAttribute("aria-label","เลขอ้างอิง");
  const remove=button("นำช่องทางออก",()=>{row.remove();invalidateLines();sync();});
  const qrBtn=button("สร้าง QR รับเงินโอน",()=>void showQr(row));qrBtn.className="pp-button";qrBtn.hidden=method!=="transfer";const box=make("div");box.className="pp-code";box.hidden=true;
  const cashBtn=button("รับเงินสด / คำนวณเงินทอน",()=>openCash(row));cashBtn.className="cash-button";cashBtn.hidden=method!=="cash";
  const summary=make("p");summary.className="wana-cash-summary";summary.setAttribute("aria-live","polite");
  row.append(choices,amt,ref,remove,cashBtn,summary,qrBtn,box);$("payLines").append(row);
  for(const el of [amt,ref]){el.addEventListener("input",()=>{invalidateLines();sync();});el.addEventListener("change",()=>{invalidateLines();sync();});}
  return row;
 }
 function edit(b){if(busy||!canWrite()||!loaded)return;reset();selected=b;setDiscountInputs();$("payEditor").hidden=false;$("payTitle").textContent="รับชำระ "+billName(b);$("payDue").textContent="ยอดคงเหลือ "+money(cents(b.remaining));if(!b.orders)$("payDue").textContent+=" · สามารถระบุยอดจ่ายบางส่วนได้";if(cents(b.remaining)>0)addLine("cash",String(b.remaining));sync();$("payEditor").scrollIntoView({block:"start"});}
 async function applyDiscount(){
  if(busy||retry||discountUncertain||!loaded||!selected||!discountAvailable()||!getToken())return;
  const draft=discountDraft();
  if(!discountRetry){
   if(draft.error||!discountDirty())return;
   discountRetry={p_store:store,p_request:crypto.randomUUID(),p_order_ids:selectedOrders().map(o=>o.id),p_type:draft.type,p_value:draft.raw,p_expected:selectedOrders().map(o=>({order_id:o.id,revision:o.revision}))};
  }
  const v=version,previous=selected,payload=discountRetry,method=getLines()[0]?.method||"cash";
  busy=true;invalidateLines();sync();status("กำลังบันทึกส่วนลดทั้งบิล...");
  try{
   const result=await rpc("wana_set_bill_discount",payload);if(v!==version||!getToken())return;
   if(result?.request_id!==payload.p_request)throw Error("Unconfirmed discount result");
   const fresh=await rpc("wana_payment_board",{p_store:store});if(v!==version||!getToken())return;
   if(!Array.isArray(fresh))throw Error("Invalid payment board");
   bills=fresh;selected=selectedFrom(fresh,previous);
   if(!selected||selectedOrders().every(isClosed)){
    reset();$("payBillMode").value="paid";render();status("บันทึกส่วนลดแล้ว · ตรวจสอบบิลล่าสุดในประวัติชำระเงิน");
   }else{
    const applied=(result.orders||[]).length===selectedOrders().length&&selectedOrders().every(o=>(result.orders||[]).some(saved=>saved.id===o.id&&saved.revision===o.revision));
    setDiscountInputs(applied?{type:payload.p_type,value:cents(payload.p_value)}:undefined);showDiscount(false);
    $("payDue").textContent="ยอดคงเหลือ "+money(cents(selected.remaining));
    $("payLines").replaceChildren();if(cents(selected.remaining)>0)addLine(method,String(selected.remaining));render();
    status(cents(selected.total)===0?"บันทึกส่วนลดแล้ว · ยอดสุทธิ 0.00 บาท กรุณายืนยันปิดบิล":"บันทึกส่วนลดแล้ว · ยอดสุทธิ "+money(cents(selected.total))+" กรุณาตรวจยอดรับชำระอีกครั้ง");
   }
   window.dispatchEvent(new CustomEvent("wana:payment-saved",{detail:{storeId:store}}));
  }catch(e){
   if(v===version){if([400,401,403,404,409,422].includes(e.status)){discountRetry=null;discountUncertain=true;status("ยังยืนยันยอดส่วนลดไม่ได้ บิลอาจเปลี่ยนหรือมีการรับชำระแล้ว กรุณาโหลดบิลล่าสุด");}else status("ยังไม่ทราบผลส่วนลด กรุณากดตรวจสอบส่วนลดเดิม เพื่อป้องกันบันทึกซ้ำ");}
  }finally{if(v===version){busy=false;sync();}}
 }
 $("payDiscountToggle").onclick=()=>{if(!busy&&!retry&&!discountBlocked()&&selected){showDiscount($("payDiscount").hidden);sync();}};
 $("payDiscountDiscard").onclick=()=>{if(!busy&&!retry&&!discountRetry&&!discountUncertain&&discountSaved){$("payDiscountType").value=discountSaved.type;$("payDiscountValue").value=(discountSaved.value/100).toFixed(2);showDiscount(false);sync();}};
 $("payDiscountApply").onclick=()=>void applyDiscount();
 for(const id of ["payDiscountType","payDiscountValue"])$(id).addEventListener(id==="payDiscountType"?"change":"input",()=>{if(!busy&&!retry&&!discountRetry){invalidateLines();sync();}});
 $("payZeroSubmit").onclick=async()=>{
  if(busy||discountBlocked()||!loaded||!canWrite()||!getToken()||!zeroSelection())return;
  if(!retry){
   retry=selected.orders?{p_store:store,p_table:selected.table_id,p_batch:crypto.randomUUID(),p_plan:tablePlan(selected,[])}:{p_store:store,p_order:selected.id};
  }
  const v=version,payload=retry;busy=true;sync();
  try{
   const result=await rpc(payload.p_table?"wana_record_selected_table_payment":"wana_close_paid_order",payload);
   if(v!==version||!getToken())return;
   if(payload.p_batch&&result?.batch_id!==payload.p_batch)throw Error("Unconfirmed zero bill result");
   reset();busy=false;$("payBillMode").value="paid";await load();
   if(v+1===version&&loaded)status("ปิดบิลยอด 0.00 บาทแล้ว · ไม่มีรายการรับเงิน");
   window.dispatchEvent(new CustomEvent("wana:payment-saved",{detail:{storeId:store}}));
  }catch(e){
   if(v===version){
    if([400,401,403,404,409,422].includes(e.status)){reset();busy=false;await load();if(v+1===version)status("ยังปิดบิลไม่ได้ กรุณาตรวจสอบยอดล่าสุด");}
    else status("ยังไม่ทราบผลปิดบิล กรุณากดตรวจสอบการปิดบิลเดิม เพื่อป้องกันทำรายการซ้ำ");
   }
  }finally{if(v===version){busy=false;sync();}}
 };
 async function load(){
  if(!store||!getToken()||busy)return;
  const v=++version;busy=true;loaded=false;sync();status("กำลังโหลดบิล...");
  try{const data=await rpc("wana_payment_board",{p_store:store});if(v!==version||!getToken())return;if(!Array.isArray(data))throw Error();bills=data;loaded=true;render();try{const cfg=await getSettings();if(v!==version)return;showSettings(cfg);}catch{if(v!==version)return;showSettings(null);$("ppState").textContent="โหลดการตั้งค่า QR ไม่สำเร็จ";}status("โหลดบิลล่าสุดแล้ว · บิลที่ชำระครบจะแยกออกจากบิลค้าง");}
  catch{if(v===version){bills=[];render();status("โหลดบิลไม่สำเร็จ");}}
  finally{if(v===version){busy=false;sync();}}
 }
 async function closeBill(b){
  if(busy||!loaded||!canWrite())return;const v=version;busy=true;sync();
  try{await rpc("wana_close_paid_order",{p_store:store,p_order:b.id});if(v!==version)return;busy=false;await load();if(v+1===version&&loaded)status("ปิดบิล #"+b.order_no+" แล้ว");}
  catch{if(v===version){busy=false;await load();if(v+1===version)status("ยังยืนยันการปิดบิลไม่ได้ ตรวจสอบข้อมูลล่าสุด");}}
  finally{if(v===version){busy=false;sync();}}
 }
 $("paySubmit").onclick=async()=>{
  if(busy||discountBlocked()||!loaded||!selected||!canWrite()||!getToken())return;
  if(!retry){
   if(!calculate())return;
   const lines=getLines();if(!selected.orders&&selected.revision&&lines[0])lines[0].expected_revision=selected.revision;
   retry=selected.orders?{p_store:store,p_table:selected.table_id,p_batch:crypto.randomUUID(),p_plan:tablePlan(selected,lines)}:{p_store:store,p_order:selected.id,p_batch:crypto.randomUUID(),p_lines:lines};
  }
  const v=version;busy=true;sync();status("กำลังบันทึกรายการ...");
  try{const r=await rpc(retry.p_table?(selected.subset?"wana_record_selected_table_payment":"wana_record_table_payment"):"wana_record_split_payment",retry);if(v!==version)return;if(r?.batch_id!==retry.p_batch)throw Error();const paidTable=selected.table_id,subset=!!selected.subset;window.dispatchEvent(new CustomEvent("wana:payment-saved",{detail:{storeId:store}}));reset();busy=false;await load();if(v+1===version&&loaded){const remaining=subset?bills.filter(o=>o.table_id===paidTable&&o.channel==="dine_in").reduce((sum,o)=>sum+cents(o.remaining),0):cents(r.remaining);status("บันทึกรับชำระแล้ว · "+(subset?"ยอดค้างทั้งโต๊ะ ":"คงเหลือ ")+money(remaining));}}
  catch(e){if(v===version){if([400,401,403,404,409,422].includes(e.status)){reset();busy=false;await load();if(v+1===version)status("ไม่สามารถบันทึกได้ ตรวจสอบยอดคงเหลือล่าสุดก่อนทำใหม่");}else status("ยังไม่ทราบผล กรุณาลองตรวจสอบรายการเดิมเพื่อป้องกันบันทึกซ้ำ");}}
  finally{if(v===version){busy=false;sync();}}
 };
 $("payAdd").onclick=()=>{if(!busy&&!retry&&!discountBlocked()&&loaded&&selected&&canWrite()){const remaining=Math.max(0,cents(selected.remaining)-getLines().reduce((a,x)=>a+cents(x.amount||0),0));invalidateLines();addLine("transfer",remaining?String(remaining/100):"");sync();}};
 $("cashReceived").oninput=calculateCash;
 $("cashClose").onclick=()=>{if(!busy&&!retry)closeCash();};
 $("cashDialog").addEventListener("close",()=>{if(!$("cashDialog").open)cashRow=null;});
 $("cashApply").onclick=()=>{
  if(busy||retry||discountBlocked()||!loaded||!selected||!canWrite()||!getToken())return;
  const tender=calculateCash();if(!tender)return;
  tenders.set(cashRow,tender);closeCash();sync();
  status("คำนวณเงินทอนแล้ว กดบันทึกรับชำระเมื่อได้รับเงินครบ");
 };
 window.addEventListener("wana:pay-target",async e=>{const target=e.detail;if(!target||!stores.some(s=>s.id===target.storeId&&s.write)||!getToken())return;if(busy||retry||selected){status("กรุณาจบรายการรับชำระที่เปิดอยู่ก่อน แล้วเลือกใหม่");return;}store=target.storeId;$("payStore").value=store;$("payBillFilter").value="";$("payBillMode").value="unpaid";await load();if(!loaded||store!==target.storeId||busy||selected)return;const rows=visibleBills(bills,"unpaid");if(target.orderId){const bill=rows.find(b=>b.id===target.orderId);if(bill)edit(bill);else status("บิลนี้ไม่มีค้างชำระแล้ว");return;}const group=grouped(rows).find(b=>b.table_id===target.tableId&&b.orders);if(!group){status("โต๊ะนี้ไม่มีบิลค้างชำระแล้ว");return;}$("payBillFilter").value=group.id;render();sync();$("payBills").scrollIntoView({block:"start"});});
 $("payCancel").onclick=()=>{if(!busy&&!retry&&!discountRetry){reset();sync();}};$("payReload").onclick=()=>{if(!busy&&!retry&&!discountRetry){reset();void load();}};
 $("payBillFilter").onchange=()=>{if(!busy&&!selected&&!retry){render();sync();}};
 $("payBillMode").onchange=()=>{if(!busy&&!selected&&!retry){$("payBillFilter").value="";render();sync();}};
 function choosePaymentTab(mode){if(busy||selected||retry||discountRetry)return;$("payBillMode").value=mode;$("payBillMode").dispatchEvent(new Event("change",{bubbles:true}));}
 $("payReceiveTab").onclick=()=>choosePaymentTab("unpaid");$("payHistoryTab").onclick=()=>choosePaymentTab("paid");
 for(const id of ["payReceiveTab","payHistoryTab"])$(id).addEventListener("keydown",event=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)||busy||selected||retry||discountRetry)return;event.preventDefault();const history=event.key==="End"||event.key!=="Home"&&id==="payReceiveTab";choosePaymentTab(history?"paid":"unpaid");$(history?"payHistoryTab":"payReceiveTab").focus();});
 $("payStore").onchange=()=>{if(!busy&&!selected&&!retry){store=$("payStore").value;bills=[];$("payBillFilter").value="";$("payBillMode").value="unpaid";void load();}};
 function clear(){version++;stores=[];store="";bills=[];busy=false;loaded=false;showSettings(null);reset();$("payStore").replaceChildren();$("payBillFilter").value="";$("payBillMode").value="unpaid";$("payBills").replaceChildren();status("");root.hidden=true;}
 function refreshStores(list){
  const next=(Array.isArray(list)?list:[]).filter(s=>s.read);
  if(!store||!next.some(s=>s.id===store)){clear();stores=next;fill($("payStore"),stores);store=stores[0]?.id||"";root.hidden=!store;if(store)void load();return;}
  stores=next;fill($("payStore"),stores);$("payStore").value=store;sync();
 }
 window.addEventListener("wana:order-changed",event=>{
  if(event.detail?.storeId!==store||!getToken()||busy||retry||discountRetry)return;
  if(!selected){void load();return;}
  if(!event.detail.orderId||selected.orders&&!selected.subset||selectedOrders().some(o=>o.id===event.detail.orderId)){
   discountUncertain=true;invalidateLines();status("รายการในบิลเปลี่ยน กรุณาโหลดบิลล่าสุดก่อนรับชำระ");sync();
  }
 });
 return {open(list){clear();refreshStores(list);},refreshStores,clear};
};
