"use strict";
window.createWanaPayments=function({request,getToken}){
 const root=document.getElementById("paymentPanel"),$=id=>document.getElementById(id);
 root.innerHTML=`<hr><h2>แคชเชียร์และชำระเงิน</h2><p class="note">บันทึกตามหลักฐานที่ตรวจสอบแล้ว · ไทยช่วยไทยบันทึกด้วยตนเอง ไม่ได้เชื่อมระบบภาครัฐหรือธนาคาร</p>
 <label for="payStore">ร้าน / สาขา</label><select id="payStore"></select><p id="payStatus" role="status" aria-live="polite"></p><button id="payReload" type="button">โหลดบิลล่าสุด</button>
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
 let stores=[],store="",bills=[],selected=null,busy=false,loaded=false,version=0,retry=null;
 const canWrite=()=>!!stores.find(x=>x.id===store)?.write;
 const status=t=>$("payStatus").textContent=t;
 async function rpc(name,body){const token=getToken();if(!token)throw Error("No session");return request("/rest/v1/rpc/"+name,{method:"POST",token,body,signal:AbortSignal.timeout(20000)});}
 function fill(el,rows){el.replaceChildren();for(const r of rows){const o=make("option",r.name);o.value=r.id;el.append(o);}}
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
  const remove=button("นำช่องทางออก",()=>{row.remove();$("payVerified").checked=false;sync();});
  row.append(sel,amt,ref,remove);$("payLines").append(row);
  for(const el of [sel,amt,ref]){el.addEventListener("input",()=>{$("payVerified").checked=false;sync();});el.addEventListener("change",()=>{$("payVerified").checked=false;sync();});}
 }
 function edit(b){if(busy||!canWrite()||!loaded)return;reset();selected=b;$("payEditor").hidden=false;$("payTitle").textContent="รับชำระบิล #"+b.order_no;$("payDue").textContent="ยอดคงเหลือ "+money(cents(b.remaining));addLine("cash",String(b.remaining));sync();$("payEditor").scrollIntoView({block:"start"});}
 async function load(){
  if(!store||!getToken()||busy)return;
  const v=++version;busy=true;loaded=false;sync();status("กำลังโหลดบิล...");
  try{const data=await rpc("wana_payment_board",{p_store:store});if(v!==version||!getToken())return;if(!Array.isArray(data))throw Error();bills=data;loaded=true;render();status("โหลดบิลล่าสุดแล้ว");}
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
 $("payAdd").onclick=()=>{if(!busy&&!retry){const remaining=Math.max(0,cents(selected?.remaining||0)-getLines().reduce((a,x)=>a+cents(x.amount||0),0));addLine("transfer",remaining?String(remaining/100):"");$("payVerified").checked=false;sync();}};
 $("payVerified").onchange=sync;$("payCancel").onclick=()=>{if(!busy&&!retry){reset();sync();}};$("payReload").onclick=()=>{if(!busy&&!retry){reset();void load();}};
 $("payStore").onchange=()=>{if(!busy&&!selected&&!retry){store=$("payStore").value;bills=[];void load();}};
 function clear(){version++;stores=[];store="";bills=[];busy=false;loaded=false;reset();$("payStore").replaceChildren();$("payBills").replaceChildren();status("");root.hidden=true;}
 return {open(list){clear();stores=list.filter(s=>s.read);fill($("payStore"),stores);store=stores[0]?.id||"";root.hidden=!store;if(store)void load();},clear};
};