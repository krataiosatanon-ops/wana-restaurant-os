"use strict";
// Local-only handoff to WANA Print Connect on iPad. No network requests.
window.WanaPrintConnect=(()=>{
 const KEY="wana.print.connect.v1",KITCHEN_KEY="wana.print.connect.kitchen.v1",ROUTES_KEY="wana.print.connect.routes.v1",BATCH_KEY="wana.print.connect.batch.v2",AUTO_KEY="wana.print.connect.auto.v1",MAX_HEIGHT=8192,MAX_PAGES=8;
 const validIp=ip=>{
  if(typeof ip!=="string"||!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))return false;
  const parts=ip.split(".").map(Number);if(parts.some((p,i)=>p>255||String(p)!==ip.split(".")[i]))return false;
  const [a,b]=parts;
  return a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
 };
 function readProfile(key=KEY){try{const p=JSON.parse(localStorage.getItem(key));if(validIp(p?.ip)&&[512,576].includes(p.dots))return {ip:p.ip,dots:p.dots,cut:p.cut===true};}catch{}return {ip:"",dots:576,cut:true};}
 function writeProfile(p,key=KEY){if(!validIp(p.ip)||![512,576].includes(p.dots))throw Error("กรอก IP ของเครื่องพิมพ์ในเครือข่ายร้านให้ถูกต้อง");localStorage.setItem(key,JSON.stringify(p));return p;}
 function readRoutes(){try{const entries=JSON.parse(localStorage.getItem(ROUTES_KEY));if(Array.isArray(entries))return new Map(entries.filter(x=>Array.isArray(x)&&typeof x[0]==="string"&&["main","kitchen"].includes(x[1])));}catch{}return new Map();}
 const uuid=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
 function dispatchItemIds(result,orderId){
  const ids=result?.queued_item_ids;
  if(result?.order_id!==orderId||!Number.isSafeInteger(result.queued_count)||result.queued_count<0||!Array.isArray(ids)||ids.length!==result.queued_count||ids.length>1000||ids.some(id=>!uuid(id))||new Set(ids).size!==ids.length)return null;
  return ids.slice();
 }
 function autoPrintEnabled(){try{return localStorage.getItem(AUTO_KEY)!=="off";}catch{return true;}}
 function setAutoPrintEnabled(enabled){try{localStorage.setItem(AUTO_KEY,enabled?"on":"off");return true;}catch{return false;}}
 function batchEnabled(){try{return localStorage.getItem(BATCH_KEY)==="on";}catch{return false;}}
 const normalize=name=>String(name??"").normalize("NFC").trim().replace(/\s+/g," ");
 function stationRoute(name,routes){
  const key=normalize(name);
  if(routes.has(key))return routes.get(key);
  if(["บาร์น้ำ","บาร์เครื่องดื่ม","เครื่องดื่ม","ครัวพิซซ่า","พิซซ่า"].includes(key))return "main";
  if(["ครัว","ครัวอาหาร","อาหาร","ครัวร้อน","ครัวหลัก"].includes(key))return "kitchen";
  return null;
 }
 // Prefer structured station metadata. Older cached POS versions can still route by the exact receipt heading.
 function stationName(sheet){
  if(sheet.dataset.wanaPrintKind==="customer")return null;
  if(sheet.dataset.wanaPrintKind==="kitchen")return normalize(sheet.dataset.wanaStationName||"ยังไม่ระบุจุดผลิต");
  const heading=sheet.querySelector("h4")?.textContent.trim()||"",prefix="ใบรายการครัว · ";
  return heading.startsWith(prefix)?normalize(heading.slice(prefix.length))||"ยังไม่ระบุจุดผลิต":null;
 }
 function splitSheets(sheets,secondEnabled,routes,testMode=false){
  const groups={main:[],kitchen:[],unassigned:new Map(),stations:new Map()};
  for(const sheet of sheets){
   if(testMode){groups.main.push(sheet);if(secondEnabled)groups.kitchen.push(sheet);continue;}
   const name=stationName(sheet);
   if(!secondEnabled||name===null){groups.main.push(sheet);continue;}
   groups.stations.set(name,(groups.stations.get(name)||0)+1);
   const route=stationRoute(name,routes);
   if(route)groups[route].push(sheet);
   else groups.unassigned.set(name,(groups.unassigned.get(name)||0)+1);
  }
  return groups;
 }
 function drawSheet(sheet,width){
  const margin=16,inner=width-margin*2,work=document.createElement("canvas"),meas=work.getContext("2d");
  if(!meas)throw Error("อุปกรณ์ไม่รองรับการสร้างภาพใบพิมพ์");
  const ops=[];let y=13;
  const graphemes=s=>typeof Intl.Segmenter==="function"?[...new Intl.Segmenter("th",{granularity:"grapheme"}).segment(s)].map(x=>x.segment):Array.from(s);
  const font=(size,bold)=> (bold?"700 ":"400 ")+size+"px system-ui, sans-serif";
  function wrap(value,max,size,bold){
   meas.font=font(size,bold);
   const lines=[];
   for(const paragraph of String(value??"").split(/\r?\n/)){
    let line="";
    for(const g of graphemes(paragraph)){
     if(line&&meas.measureText(line+g).width>max){lines.push(line.trimEnd());line=g.trimStart();}
     else line+=g;
    }
    lines.push(line.trimEnd());
   }
   return lines;
  }
  function text(value,{size=25,bold=false,align="left",gap=5}={}){
   for(const line of wrap(value,inner,size,bold)){
    const x=align==="center"?width/2:margin;
    ops.push(ctx=>{ctx.font=font(size,bold);ctx.textAlign=align;ctx.textBaseline="top";ctx.fillText(line,x,0);});
    ops[ops.length-1].y=y;y+=Math.ceil(size*1.5);
   }
   y+=gap;
  }
  function rule(){const lineY=y+5;ops.push(ctx=>{ctx.fillRect(margin,0,inner,2);});ops[ops.length-1].y=lineY;y+=13;}
  function twoCol(node){
   const left=node.children[0],right=node.children[1],a=left?.textContent||"",b=right?.textContent||"";
   const bold=left?.tagName==="STRONG",size=25;meas.font=font(size,false);const bw=meas.measureText(b).width;
   if(bw>inner*.48){text(a,{bold});text(b,{align:"center"});return;}
   const lines=wrap(a,inner-bw-14,size,bold);
   lines.forEach((line,i)=>{
    const f=ctx=>{ctx.textBaseline="top";ctx.font=font(size,bold);ctx.textAlign="left";ctx.fillText(line,margin,0);if(!i){ctx.textAlign="right";ctx.font=font(size,false);ctx.fillText(b,width-margin,0);}};
    f.y=y;ops.push(f);y+=Math.ceil(size*1.5);
   });y+=5;
  }
  function walk(node){
   if(node.classList?.contains("wana-print-row")){twoCol(node);return;}
   if(node.tagName==="CANVAS"){
    const w=Math.min(node.width,inner);if(!w||!node.height)throw Error("QR ไม่พร้อม");const h=Math.round(node.height*w/node.width);
    const f=ctx=>{ctx.imageSmoothingEnabled=false;ctx.drawImage(node,(width-w)/2,0,w,h);};f.y=y;ops.push(f);y+=h+10;return;
   }
   if(node.tagName==="ARTICLE"||node.classList?.contains("wana-print-summary")||node.classList?.contains("wana-print-qr"))rule();
   if(node.children.length){for(const ch of node.children)walk(ch);return;}
   const t=node.textContent?.trim();if(!t)return;
   if(node.classList?.contains("wana-print-table-footer")){rule();text(t,{size:42,bold:true,align:"center",gap:8});return;}
   const center=node.classList?.contains("wana-print-center")||node.classList?.contains("wana-print-payment-status")||node.parentElement?.classList.contains("wana-print-qr");
   const bold=["H3","H4","STRONG"].includes(node.tagName)||node.classList?.contains("wana-print-note")||node.classList?.contains("wana-print-payment-status");
   text(t,{size:node.tagName==="H3"?34:node.tagName==="H4"?28:node.tagName==="SMALL"?21:25,bold,align:center?"center":"left"});
  }
  for(const node of sheet.children)walk(node);y+=20;
  if(y>MAX_HEIGHT)throw Error("ใบพิมพ์ยาวเกินขนาดที่รองรับ กรุณาเลือกพิมพ์ทีละจุดผลิต");
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=y;const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.fillStyle="#fff";ctx.fillRect(0,0,width,y);ctx.fillStyle="#000";
  for(const f of ops){ctx.save();ctx.translate(0,f.y);f(ctx);ctx.restore();}
  const pixels=ctx.getImageData(0,0,width,y).data,rowBytes=width/8,packed=new Uint8Array(rowBytes*y);
  for(let yy=0;yy<y;yy++)for(let xx=0;xx<width;xx++){const i=(yy*width+xx)*4,lum=(pixels[i]*299+pixels[i+1]*587+pixels[i+2]*114)/1000;if(lum<180)packed[yy*rowBytes+(xx>>3)]|=128>>(xx&7);}
  let raw="";for(let at=0;at<packed.length;at+=8192)raw+=String.fromCharCode(...packed.subarray(at,at+8192));
  return {width,height:y,raster:btoa(raw)};
 }
 function makeTarget(sheets,profile){
  if(!validIp(profile.ip)||![512,576].includes(profile.dots)||typeof profile.cut!=="boolean")throw Error("ยังไม่ได้ตั้งค่า IP ของเครื่องพิมพ์");
  if(!sheets.length||sheets.length>MAX_PAGES)throw Error("กรุณาเลือกใบพิมพ์ 1–8 ใบ");
  return {ip:profile.ip,port:9100,cut:profile.cut,pages:sheets.map(s=>drawSheet(s,profile.dots))};
 }
 function asFile(job){
  const value=JSON.stringify(job);if(value.length>6500000)throw Error("งานพิมพ์มีขนาดใหญ่เกินไป กรุณาพิมพ์ทีละจุดผลิต");
  return new File([value],"wana-print-job.txt",{type:"text/plain"});
 }
 function makeJob(sheets,profile){
  return asFile({format:"wana-print-v1",id:crypto.randomUUID(),created:Math.floor(Date.now()/1000),...makeTarget(sheets,profile)});
 }
 function makeBatchJob(destinations){
  if(!Array.isArray(destinations)||destinations.length!==2||destinations[0].profile.ip===destinations[1].profile.ip)throw Error("กรุณาตั้งค่าเครื่องพิมพ์สองเครื่องให้มี IP ต่างกัน");
  if(destinations.reduce((n,x)=>n+x.sheets.length,0)>MAX_PAGES)throw Error("งานพิมพ์มีจำนวนใบเกินขนาดที่รองรับ กรุณาแยกส่ง");
  return asFile({format:"wana-print-v2",id:crypto.randomUUID(),created:Math.floor(Date.now()/1000),jobs:destinations.map(({sheets,profile})=>makeTarget(sheets,profile))});
 }
 function download(file){
  const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function mount({area,canPrint,report,testMode=false}){
  const $=id=>document.getElementById(id),panel=$("wanaDirectPanel");if(!panel)return null;
  const ip=$("wanaDirectIp"),dots=$("wanaDirectDots"),cut=$("wanaDirectCut"),save=$("wanaDirectSave"),share=$("wanaDirectShare"),downloadButton=$("wanaDirectDownload"),feedback=$("wanaDirectStatus");
  const el=(tag,label)=>{const node=document.createElement(tag);if(label!==undefined)node.textContent=label;return node;};
  const button=label=>{const node=el("button",label);node.type="button";return node;};
  const field=(parent,label,node,id)=>{const l=el("label",label);l.htmlFor=id;node.id=id;parent.append(l,node);};
  const settings=save.parentElement;
  const primaryLabel=panel.querySelector('label[for="wanaDirectIp"]');if(primaryLabel)primaryLabel.textContent="IP เครื่องบาร์น้ำ / พิซซ่า / ลูกค้า (พอร์ต 9100)";
  save.textContent="บันทึกเครื่องเดิม";
  const divider=el("hr");const heading=el("strong","เครื่องที่ 2 · ครัวอาหาร");settings.append(divider,heading);
  const kitchenIp=el("input");kitchenIp.type="text";kitchenIp.inputMode="decimal";kitchenIp.autocomplete="off";kitchenIp.placeholder="192.168.x.x";
  field(settings,"IP เครื่องครัว (เว้นว่างหากไม่ใช้)",kitchenIp,"wanaKitchenIp");
  const kitchenDots=dots.cloneNode(true);field(settings,"ความกว้างหัวพิมพ์ครัว",kitchenDots,"wanaKitchenDots");
  const kitchenCut=el("input");kitchenCut.type="checkbox";kitchenCut.id="wanaKitchenCut";
  const cutLabel=el("label");cutLabel.className="wana-cut-label";cutLabel.append(kitchenCut,document.createTextNode("ตัดกระดาษอัตโนมัติ (ครัว)"));settings.append(cutLabel);
  const kitchenSave=button("บันทึกเครื่องครัว");kitchenSave.id="wanaKitchenSave";settings.append(kitchenSave);
  const note=el("p","อนุญาต IP ทั้งสองเครื่องใน a-Shell ด้วย --allow พร้อมกัน ใช้ Shortcut WANA Print เดิมได้");note.className="small-note";settings.append(note);
  const combined=el("input");combined.type="checkbox";combined.id="wanaBatchEnabled";
  const combinedLabel=el("label");combinedLabel.className="wana-cut-label";combinedLabel.append(combined,document.createTextNode("เปิดโหมดส่งทั้งสองเครื่องครั้งเดียว (ตัวช่วยรุ่น 2.0)"));settings.append(combinedLabel);
  const upgradeNote=el("p","เปิดหลังอัปเดตไฟล์ wana-print-connect.py บน a-Shell เป็นรุ่น 2.0 แล้วเท่านั้น · ถ้ายังใช้รุ่นเดิม ให้ส่งแยกเครื่องได้ตามปกติ");upgradeNote.className="small-note";settings.append(upgradeNote);
  combined.onchange=()=>{if(busy)return;try{localStorage.setItem(BATCH_KEY,combined.checked?"on":"off");msg(combined.checked?"เปิดโหมดส่งทั้งสองเครื่องแล้ว":"ใช้โหมดส่งแยกเครื่อง");update();}catch{combined.checked=batchEnabled();msg("บันทึกการตั้งค่าไม่สำเร็จ");}};
  const statusLine=el("p");statusLine.className="small-note";feedback.before(statusLine);
  const assign=el("div");assign.className="wana-direct-settings";feedback.before(assign);
  const toolbar=share.parentElement,kitchenShare=button("ส่งไปครัวอาหาร"),kitchenDownload=button("บันทึกไฟล์ครัว");
  kitchenShare.id="wanaKitchenShare";kitchenDownload.id="wanaKitchenDownload";toolbar.append(kitchenShare,kitchenDownload);
  const allShare=button("ส่งทุกเครื่องทีเดียว"),allDownload=button("บันทึกไฟล์รวม");
  allShare.id="wanaAllShare";allDownload.id="wanaAllDownload";toolbar.append(allShare,allDownload);
  const routeNote=el("p");routeNote.className="small-note";toolbar.after(routeNote);
  let config=readProfile(),kitchen=readProfile(KITCHEN_KEY),routes=readRoutes(),busy=false,lastAssignKey="";
  const msg=t=>{feedback.textContent=t;};
  const sheets=()=>Array.from(area.querySelectorAll(".wana-print-sheet"));
  const groups=()=>splitSheets(sheets(),!!kitchen.ip,routes,testMode);
  function batchReady(split){return batchEnabled()&&!!config.ip&&!!kitchen.ip&&config.ip!==kitchen.ip&&split.main.length>0&&split.kitchen.length>0&&split.unassigned.size===0;}
  let attempt=0,watchdog=null;
  function release(){
   clearTimeout(watchdog);watchdog=null;busy=false;attempt++;
  }
  function update(){
   const pages=sheets(),ready=canPrint()&&pages.length>0,split=splitSheets(pages,!!kitchen.ip,routes,testMode);
   if(!ready&&busy)release();
   panel.hidden=!ready;
   const both=split.main.length>0&&split.kitchen.length>0;
   const batch=batchReady(split);
   allShare.hidden=allDownload.hidden=!batch;
   allShare.disabled=allDownload.disabled=!ready||busy||!batch;
   allShare.textContent="ส่ง WANA Print ทุกเครื่อง ("+(split.main.length+split.kitchen.length)+" ใบ)";
   // Keep single-printer actions visible for safe recovery/reprint.
   if(batch&&toolbar.firstElementChild!==allShare)toolbar.prepend(allShare,allDownload);
   combined.checked=batchEnabled();combined.disabled=busy;

   const showMain=!kitchen.ip||split.main.length>0;
   share.hidden=downloadButton.hidden=!showMain;
   share.disabled=downloadButton.disabled=!ready||busy||!config.ip||split.main.length===0;
   kitchenShare.hidden=kitchenDownload.hidden=!kitchen.ip||split.kitchen.length===0;
   kitchenShare.disabled=kitchenDownload.disabled=!ready||busy||!kitchen.ip||split.kitchen.length===0;
   share.textContent=kitchen.ip?"ส่งไป"+(testMode?"เครื่องเดิม (ทดสอบ)":split.main.some(s=>stationName(s)===null)?"เครื่องลูกค้า":"บาร์น้ำ / พิซซ่า")+" ("+split.main.length+" ใบ)":"ส่งไป WANA Print บน iPad";
   downloadButton.textContent=kitchen.ip?"บันทึกไฟล์เครื่องเดิม":"บันทึกไฟล์พิมพ์";
   kitchenShare.textContent="ส่งไปครัวอาหาร ("+split.kitchen.length+" ใบ)";
   statusLine.textContent=(config.ip?"เครื่องเดิม: "+config.ip+":9100":"ยังไม่ตั้งค่าเครื่องเดิม")+(kitchen.ip?" · ครัว: "+kitchen.ip+":9100":"");
   routeNote.textContent=kitchen.ip?(batch?"ส่งทุกเครื่องได้ในครั้งเดียว · หากเครื่องใดผิดพลาด ให้ตรวจใบจริงแล้วเลือกพิมพ์ซ้ำเฉพาะเครื่องนั้น":both?"ส่งแยกเครื่อง หรืออัปเดตตัวช่วยเป็นรุ่น 2.0 แล้วเปิดโหมดส่งทุกเครื่องครั้งเดียว":testMode?"เลือกเครื่องทดสอบและตรวจผลจริง":"ส่งไปยังเครื่องตามจุดผลิต · ตรวจผลก่อนส่งซ้ำ"):"";
   const key=JSON.stringify([...split.stations].map(([name,count])=>[name,count,routes.get(name)]));
   if(lastAssignKey!==key){
    lastAssignKey=key;assign.replaceChildren();
    if(split.stations.size){
     const details=el("details");details.open=split.unassigned.size>0;
     details.append(el("summary","กำหนดเครื่องพิมพ์ตามจุดผลิต"));
     const fields=el("div");fields.className="wana-direct-settings";details.append(fields);
     if(split.unassigned.size){const warning=el("p","ยังมีใบที่ไม่ได้กำหนดเครื่องพิมพ์ กรุณาเลือกเครื่องให้จุดผลิตด้านล่างก่อนส่ง");warning.className="small-note";fields.append(warning);}
     for(const [name,count] of split.stations){
      const select=el("select");select.setAttribute("aria-label","เลือกเครื่องสำหรับ "+name);
      const auto=stationRoute(name,new Map());
      const autoLabel=auto?"อัตโนมัติ: "+(auto==="main"?"บาร์น้ำ / พิซซ่า":"ครัวอาหาร"):"เลือกเครื่อง";
      for(const [value,label] of [["",autoLabel],["main","บาร์น้ำ / พิซซ่า"],["kitchen","ครัวอาหาร"]]){const option=el("option",label);option.value=value;select.append(option);}
      select.value=routes.get(name)||"";
      const label=el("label",name+" ("+count+" ใบ)");label.append(select);fields.append(label);
      select.onchange=()=>{if(!["","main","kitchen"].includes(select.value)||busy)return;try{const next=new Map(routes);if(select.value)next.set(name,select.value);else next.delete(name);localStorage.setItem(ROUTES_KEY,JSON.stringify([...next]));routes=next;msg("บันทึกเครื่องสำหรับ "+name+" แล้ว");update();}catch(e){msg("บันทึกจุดผลิตไม่สำเร็จ");}};
     }
     assign.append(details);
    }
   }
   for(const select of assign.querySelectorAll("select"))select.disabled=busy;
   save.disabled=kitchenSave.disabled=busy;
  }
  function fill(){ip.value=config.ip;dots.value=String(config.dots);cut.checked=config.cut;kitchenIp.value=kitchen.ip;kitchenDots.value=String(kitchen.dots);kitchenCut.checked=kitchen.cut;update();}
  save.onclick=()=>{if(!canPrint()||busy)return;try{
   const p={ip:ip.value.trim(),dots:Number(dots.value),cut:cut.checked};
   if(kitchen.ip&&p.ip===kitchen.ip)throw Error("เครื่องเดิมและเครื่องครัวต้องใช้ IP คนละหมายเลข");
   config=writeProfile(p);fill();msg("บันทึกเครื่องเดิมในอุปกรณ์นี้แล้ว");
  }catch(e){msg(e.message);}};
  kitchenSave.onclick=()=>{if(!canPrint()||busy)return;try{
   const p={ip:kitchenIp.value.trim(),dots:Number(kitchenDots.value),cut:kitchenCut.checked};
   if(!p.ip){localStorage.removeItem(KITCHEN_KEY);kitchen=readProfile(KITCHEN_KEY);fill();msg("ปิดเครื่องครัวแล้ว");return;}
   if(p.ip===config.ip)throw Error("เครื่องเดิมและเครื่องครัวต้องใช้ IP คนละหมายเลข");
   kitchen=writeProfile(p,KITCHEN_KEY);fill();msg("บันทึกเครื่องครัวแล้ว · ต้องอนุญาต IP ทั้งสองบน iPad");
  }catch(e){msg(e.message);}};
  async function transfer(useShare,route,auto=false){
   if(busy||!canPrint())return;
   const split=groups(),all=route==="all",pages=all?null:split[route],profile=route==="kitchen"?kitchen:config;
   if(all?!batchReady(split):!pages.length||!profile.ip)return;
   const ticket=++attempt;
   busy=true;
   try{
    update();
    const file=all?makeBatchJob([{sheets:split.main,profile:config},{sheets:split.kitchen,profile:kitchen}]):makeJob(pages,profile);
    const name=all?"ทุกเครื่อง":route==="kitchen"?"ครัวอาหาร":"เครื่องเดิม";
    // File-only share avoids passing an extra title item to Set Name.
    if(useShare&&typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&navigator.canShare({files:[file]})){
     msg("กำลังเปิดหน้าแชร์ หากออกแล้วให้ตรวจใบที่เครื่องก่อนส่งซ้ำ");
     watchdog=setTimeout(()=>{
      if(ticket!==attempt)return;
      release();update();
      msg("ยังไม่ทราบผลจากหน้าแชร์ ตรวจใบที่เครื่องก่อนส่งซ้ำ หรือเลือกบันทึกไฟล์");
     },15000);
     await navigator.share({files:[file]});
     if(ticket!==attempt)return;
     msg("ส่งต่อไฟล์"+name+"แล้ว — ตรวจผลใน WANA Print Connect และเครื่องพิมพ์จริง");
     if(report)report("ยังไม่ได้ยืนยันว่ากระดาษออกจากเครื่องพิมพ์");
    }else if(!auto){download(file);msg("บันทึกไฟล์"+name+"แล้ว เปิดจาก Files แล้วแชร์เข้า Shortcut WANA Print");}
    else msg("กดปุ่มส่ง WANA Print เพื่อพิมพ์รายการใหม่");
   }catch(e){if(ticket!==attempt)return;msg(e?.name==="AbortError"?"ออกจากแผ่นแชร์แล้ว — ตรวจที่เครื่องก่อนส่งซ้ำ":auto?"กดปุ่มส่ง WANA Print เพื่อพิมพ์รายการใหม่ · "+(e?.message||"เปิดแผ่นแชร์อัตโนมัติไม่ได้"):e?.message||"ส่งต่องานไม่สำเร็จ");}
   finally{if(ticket===attempt){release();update();}}
  }
  share.onclick=()=>void transfer(true,"main");downloadButton.onclick=()=>void transfer(false,"main");
  kitchenShare.onclick=()=>void transfer(true,"kitchen");kitchenDownload.onclick=()=>void transfer(false,"kitchen");
  allShare.onclick=()=>void transfer(true,"all");allDownload.onclick=()=>void transfer(false,"all");
  function tryAutoShare(){
   if(testMode||busy||!canPrint()||document.hidden||!navigator.userActivation?.isActive||typeof navigator.share!=="function")return false;
   const split=groups();if(split.unassigned.size)return false;
   if(batchReady(split)){void transfer(true,"all",true);return true;}
   if(split.main.length&&split.kitchen.length)return false; // never silently print only one machine
   if(split.main.length&&config.ip){void transfer(true,"main",true);return true;}
   if(split.kitchen.length&&kitchen.ip){void transfer(true,"kitchen",true);return true;}
   return false;
  }
  window.addEventListener("storage",event=>{if(![KEY,KITCHEN_KEY,ROUTES_KEY,BATCH_KEY,null].includes(event.key))return;config=readProfile();kitchen=readProfile(KITCHEN_KEY);routes=readRoutes();fill();});
  fill();return {refresh(){if(!canPrint())msg("");update();},tryAutoShare};
 }
 return Object.freeze({validIp,drawSheet,makeJob,makeBatchJob,mount,dispatchItemIds,autoPrintEnabled,setAutoPrintEnabled});
})();