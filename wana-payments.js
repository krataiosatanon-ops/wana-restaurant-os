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
 <div id="payBills" class="menu-layout"></div>
 <section id="payEditor" class="menu-card" hidden><h3 id="payTitle"></h3><p id="payDue"></p><div id="payLines"></div>
 <button id="payAdd" type="button">เพิ่มช่องทางชำระ</button><p id="paySum"></p><p id="payError" role="status"></p>
 <label class="menu-check"><input id="payVerified" type="checkbox">ตรวจเงินสด / หลักฐานการโอน / สิทธิ์โครงการที่ได้รับอนุมัติแล้ว</label>
 <button id="paySubmit" type="button">ยืนยันรับชำระ</button><button id="payCancel" type="button">ยกเลิก</button>
 </section>`;
 const labels={cash:"เงินสด",transfer:"เงินโอน",qr:"QR / PromptPay",card:"บัตร",other:"อื่น ๆ",thai_chuai_thai_customer:"ไทยช่วยไทย — ลูกค้าจ่ายผ่านโครงการ",thai_chuai_thai_support:"ไทยช่วยไทย — ยอดสนับสนุนรอรับเงิน"};
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b;};
 const money=n=>(n/100).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท";
 const cents=n=>Math.round(Number(n)*100);
 let stores=[],store="",bills=[],selected=null,busy=false,loaded=false,version=0,retry=null,pp=null;
 const canWrite=()=>!!stores.find(x=>x.id===store)?.write;
 const status=t=>$("payStatus").textContent=t;
 async function rpc(name,body){const token=getToken();if(!token)throw Error("No session");return request("/rest/v1/rpc/"+name,{method:"POST",token,body,signal:AbortSignal.timeout(20000)});}
 function fill(el,rows){el.replaceChildren();for(const r of rows){const o=make("option",r.name);o.value=r.id;el.append(o);}}
 function clearQr(){for(const box of $("payLines").querySelectorAll(".pp-code")){box.replaceChildren();box.hidden=true;}}
 function showSettings(cfg){pp=cfg;$("ppForm").hidden=!cfg?.can_configure;$("ppState").textContent=cfg?.enabled?"พร้อมสร้าง QR · บัญชีที่ร้านระบุ: "+cfg.display_name:cfg?.configured?"ปิดใช้งาน QR":"ยังไม่มีบัญชี PromptPay ที่ตั้งค่าไว้";$("ppType").value=cfg?.recipient_type||"mobile";$("ppRecipient").value=cfg?.recipient_id||"";$("ppName").value=cfg?.display_name||"";$("ppEnabled").checked=!!cfg?.enabled;$("ppVerified").checked=false;}
 async function getSettings(){return rpc("wana_promptpay_settings",{p_store:store});}
 $("ppForm").onsubmit=async e=>{e.preventDefault();if(busy||selected||retry||!pp?.can_configure||!$("ppVerified").checked)return;const p_type=$("ppType").value,p_recipient=$("ppRecipient").value.replace(/\\s|-/g,""),p_name=$("ppName").value.trim(),p_enabled=$("ppEnabled").checked;if(!p_name||!(p_type==="mobile"?/^0[0-9]{9}$/:/^[0-9]{13}$/).test(p_recipient)){status("ตรวจสอบประเภทและหมายเลข PromptPay");return;}if(!confirm("ยืนยันบัญชีรับเงินของร้าน "+p_name+" และหมายเลขลงท้าย "+p_recipient.slice(-4)+" ?"))return;const v=version;busy=true;sync();try{await rpc("wana_set_promptpay_settings",{p_store:store,p_type,p_recipient,p_name,p_enabled});if(v!==version)return;const cfg=await getSettings();if(v!==version)return;showSettings(cfg);status("บันทึกการตั้งค่าแล้ว · ตรวจชื่อผู้รับในแอปธนาคารก่อนรับเงินจริง");}catch{if(v===version)status("ไม่สามารถยืนยันการบันทึกได้ กรุณาโหลดใหม่");}finally{if(v===version){busy=false;sync();}}};
 async function showQr(row){if(busy||retry||!loaded||!selected||!canWrite())return;const line=getLines()[[...$("payLines").children].indexOf(row)],sum=getLines().reduce((a,l)=>a+cents(l.amount||0),0),amount=cents(line?.amount||0);if(line?.method!=="qr"||!/^\\d{1,8}(\\.\\d{1,2})?$/.test(line.amount)||!Number.isSafeInteger(amount)||amount<=0||sum>cents(selected.remaining)){status("ตรวจสอบยอด QR และยอดรวมก่อน");return;}const v=version,id=selected.id;busy=true;clearQr();sync();try{const [cfg,latest]=await Promise.all([getSettings(),rpc("wana_payment_board",{p_store:store})]);if(v!==version||selected?.id!==id)return;const b=latest.find(x=>x.id===id);if(!b||cents(b.remaining)!==cents(selected.remaining)||sum>cents(b.remaining)){status("ยอดบิลเปลี่ยน กรุณายกเลิกแล้วโหลดบิลล่าสุด");return;}if(!cfg?.enabled||!cfg.recipient_id){status("กรุณาให้ Owner ตั้งค่าและเปิดใช้งาน PromptPay ก่อน");return;}const box=row.querySelector(".pp-code"),canvas=make("canvas");canvas.style.maxWidth="100%";canvas.style.height="auto";canvas.setAttribute("aria-label","QR PromptPay ยอด "+money(amount));window.WanaPromptPay.render(canvas,window.WanaPromptPay.payload(cfg.recipient_type,cfg.recipient_id,amount));box.replaceChildren(make("h3",money(amount)),make("p","บัญชีที่ร้านระบุ: "+cfg.display_name+" · ลงท้าย "+cfg.recipient_id.slice(-4)),canvas,make("p","ตรวจชื่อผู้รับและยอดในแอปธนาคารก่อนจ่าย · QR นี้ไม่ยืนยันเงินเข้า"));box.hidden=false;status("สร้าง QR แล้ว · ยังไม่ได้รับชำระ");}catch{if(v===version)status("สร้าง QR ไม่สำเร็จ กรุณาลองโหลดใหม่");}finally{if(v===version){busy=false;sync();}}}
 function getLines(){
  return [...$("payLines").children].map(row=>({method:row.querySelector("select").value,amount:row.querySelector("input[type=number]").value,reference:row.querySelector("input[type=text]").value.trim()}));
 }
 function calculate(){
  const lines=getLines(),due=cents(selected?.remaining||0);
  const sum=lines.reduce((a,l)=>a+cents(l.amount||0),0);
  const valid=!!selected&&lines.length>0&&lines.every(l=>/^\d{1,8}(\.\d{1,2})?$/.test(l.amount)&&cents(l.amount)>0&&(l.method==="cash"||l.reference.length>0))&&sum<=due;
  $("paySum").textContent="ยอดที่กรอก "+money(sum)+" · คงเหลือหลังรับชำระ "+money(due-sum);
  $("payError").textContent=sum>due?"ยอดชำระเกินยอดคงเหลือ":!valid?"กรอกยอดบวกและเลขอ้างอิงสำหรับรายการที่ไม่ใช่เงินสด":"";
  return valid;
 }
 function sync(){
  $("payStore").disabled=busy||!!selected||!!retry;$("payReload").disabled=busy||!!retry;
  for(const el of $("ppForm").querySelectorAll("input,select,button"))el.disabled=busy||!!selected||!!retry;
  for(const row of $("payLines").children){const qrBtn=row.querySelector(".pp-button");if(qrBtn)qrBtn.hidden=row.querySelector("select").value!=="qr";}
  for(const el of $("payBills").querySelectorAll("button"))el.disabled=busy||!!selected||!loaded;
  for(const el of $("payLines").querySelectorAll("input,select,button"))el.disabled=busy||!!retry;
  $("payAdd").disabled=busy||!!retry||$("payLines").children.length>=20;
  $("payVerified").disabled=busy||!!retry;$("payCancel").disabled=busy||!!retry;
  $("paySubmit").disabled=busy||!canWrite()||!loaded||(!retry&&(!calculate()||!$("payVerified").checked));
  $("paySubmit").textContent=retry?"ตรวจสอบรายการเดิม / ลองอีกครั้ง":"ยืนยันรับชำระ";
 }
 function reset(){selected=null;retry=null;$("payEditor").hidden=true;$("payLines").replaceChildren();$("payVerified").checked=false;$("paySum").textContent="";$("payError").textContent="";}
 function render(){
  const out=$("payBills");out.replaceChildren();
  if(!bills.length)out.append(make("p","ไม่มีบิลเปิดที่ต้องตรวจสอบ"));
  for(const b of bills){
   const card=make("article");card.className="menu-card";
   card.append(make("h3","#"+b.order_no+" · "+(b.channel==="takeaway"?"กลับบ้าน":b.table_name||b.channel)),make("p","ยอดบิล "+money(cents(b.total))),make("p","ยืนยันชำระ "+money(cents(b.paid))+" · รับเงินจริง "+money(cents(b.received))),make("strong","คงเหลือ "+money(cents(b.remaining))));
   if(cents(b.paid)>cents(b.received))card.append(make("p","สิทธิ์โครงการรอเงินเข้า "+money(cents(b.paid)-cents(b.received))));
   for(const p of b.payments||[]){card.append(make("p",(labels[p.method]||p.method)+" · "+money(cents(p.amount))+(p.settlement_status==="awaiting_settlement"?" · รอเงินเข้า":"")+(p.reference?" · อ้างอิง "+p.reference:"")));}
   if(canWrite()&&cents(b.remaining)>0)card.append(button("รับชำระ",()=>edit(b)));
   if(canWrite()&&b.can_close)card.append(button("ปิดบิล",()=>{if(confirm("ปิดบิล #"+b.order_no+" ?"))void closeBill(b);}));
   if(cents(b.remaining)===0&&!b.can_close)card.append(make("p","รับชำระครบแล้ว · รอเสิร์ฟครบก่อนปิดบิล"));
   out.append(card);
  }
 }
 function addLine(method="cash",amount=""){
  if($("payLines").children.length>=20)return;
  const row=make("div");row.className="menu-card";
  const sel=make("select");sel.setAttribute("aria-label","ช่องทางชำระ");for(const [key,name] of Object.entries(labels)){const o=make("option",name);o.value=key;sel.append(o);}sel.value=method;
  const amt=make("input");amt.type="number";amt.min="0.01";amt.step="0.01";amt.inputMode="decimal";amt.placeholder="ยอดชำระ (บาท)";amt.setAttribute("aria-label","ยอดชำระ");amt.value=amount;
  const ref=make("input");ref.type="text";ref.maxLength=150;ref.placeholder="เลขอ้างอิง (บังคับเมื่อไม่ใช่เงินสด)";ref.setAttribute("aria-label","เลขอ้างอิง");
  const remove=button("นำช่องทางออก",()=>{row.remove();clearQr();$("payVerified").checked=false;sync();});
  const qrBtn=button("สร้าง QR ตามยอดนี้",()=>void showQr(row));qrBtn.className="pp-button";qrBtn.hidden=method!=="qr";const box=make("div");box.className="pp-code";box.hidden=true;
  row.append(sel,amt,ref,remove,qrBtn,box);$("payLines").append(row);
  for(const el of [sel,amt,ref]){el.addEventListener("input",()=>{clearQr();$("payVerified").checked=false;sync();});el.addEventListener("change",()=>{clearQr();$("payVerified").checked=false;sync();});}
 }
 function edit(b){if(busy||!canWrite()||!loaded)return;reset();selected=b;$("payEditor").hidden=false;$("payTitle").textContent="รับชำระบิล #"+b.order_no;$("payDue").textContent="ยอดคงเหลือ "+money(cents(b.remaining));addLine("cash",String(b.remaining));sync();$("payEditor").scrollIntoView({block:"start"});}
 async function load(){
  if(!store||!getToken()||busy)return;
  const v=++version;busy=true;loaded=false;sync();status("กำลังโหลดบิล...");
  try{const data=await rpc("wana_payment_board",{p_store:store});if(v!==version||!getToken())return;if(!Array.isArray(data))throw Error();bills=data;loaded=true;render();try{const cfg=await getSettings();if(v!==version)return;showSettings(cfg);}catch{if(v!==version)return;showSettings(null);$("ppState").textContent="โหลดการตั้งค่า QR ไม่สำเร็จ";}status("โหลดบิลล่าสุดแล้ว");}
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
  if(busy||!loaded||!selected||!canWrite()||!getToken())return;
  if(!retry){if(!calculate()||!$("payVerified").checked)return;const lines=getLines();if(!confirm("ยืนยันบันทึกการรับชำระ "+money(lines.reduce((a,x)=>a+cents(x.amount),0))+" ?"))return;retry={p_store:store,p_order:selected.id,p_batch:crypto.randomUUID(),p_lines:lines};}
  const v=version;busy=true;sync();status("กำลังบันทึกรายการ...");
  try{const r=await rpc("wana_record_split_payment",retry);if(v!==version)return;if(r?.batch_id!==retry.p_batch)throw Error();reset();busy=false;await load();if(v+1===version&&loaded)status("บันทึกรับชำระแล้ว · คงเหลือ "+money(cents(r.remaining)));}
  catch(e){if(v===version){if([400,401,403,404,409,422].includes(e.status)){reset();busy=false;await load();if(v+1===version)status("ไม่สามารถบันทึกได้ ตรวจสอบยอดคงเหลือล่าสุดก่อนทำใหม่");}else status("ยังไม่ทราบผล กรุณาลองตรวจสอบรายการเดิมเพื่อป้องกันบันทึกซ้ำ");}}
  finally{if(v===version){busy=false;sync();}}
 };
 $("payAdd").onclick=()=>{if(!busy&&!retry){const remaining=Math.max(0,cents(selected?.remaining||0)-getLines().reduce((a,x)=>a+cents(x.amount||0),0));clearQr();addLine("transfer",remaining?String(remaining/100):"");$("payVerified").checked=false;sync();}};
 $("payVerified").onchange=sync;$("payCancel").onclick=()=>{if(!busy&&!retry){reset();sync();}};$("payReload").onclick=()=>{if(!busy&&!retry){reset();void load();}};
 $("payStore").onchange=()=>{if(!busy&&!selected&&!retry){store=$("payStore").value;bills=[];void load();}};
 function clear(){version++;stores=[];store="";bills=[];busy=false;loaded=false;showSettings(null);reset();$("payStore").replaceChildren();$("payBills").replaceChildren();status("");root.hidden=true;}
 return {open(list){clear();stores=list.filter(s=>s.read);fill($("payStore"),stores);store=stores[0]?.id||"";root.hidden=!store;if(store)void load();},clear};
};