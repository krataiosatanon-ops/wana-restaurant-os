"use strict";
// Local-only handoff to WANA Print Connect on iPad. No network requests.
window.WanaPrintConnect=(()=>{
 const KEY="wana.print.connect.v1",MAX_HEIGHT=8192,MAX_PAGES=8;
 const validIp=ip=>{
  if(typeof ip!=="string"||!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))return false;
  const parts=ip.split(".").map(Number);if(parts.some((p,i)=>p>255||String(p)!==ip.split(".")[i]))return false;
  const [a,b]=parts;
  return a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
 };
 function readProfile(){try{const p=JSON.parse(localStorage.getItem(KEY));if(validIp(p?.ip)&&[512,576].includes(p.dots))return {ip:p.ip,dots:p.dots,cut:p.cut===true};}catch{}return {ip:"",dots:576,cut:true};}
 function writeProfile(p){if(!validIp(p.ip)||![512,576].includes(p.dots))throw Error("กรอก IP ของเครื่องพิมพ์ในเครือข่ายร้านให้ถูกต้อง");localStorage.setItem(KEY,JSON.stringify(p));return p;}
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
 function makeJob(sheets,profile){
  if(!validIp(profile.ip)||![512,576].includes(profile.dots))throw Error("ยังไม่ได้ตั้งค่า IP ของเครื่องพิมพ์");
  if(!sheets.length||sheets.length>MAX_PAGES)throw Error("กรุณาเลือกใบพิมพ์ 1–8 ใบ");
  const job={format:"wana-print-v1",id:crypto.randomUUID(),created:Math.floor(Date.now()/1000),ip:profile.ip,port:9100,cut:profile.cut,pages:sheets.map(s=>drawSheet(s,profile.dots))};
  const value=JSON.stringify(job);if(value.length>6500000)throw Error("งานพิมพ์มีขนาดใหญ่เกินไป กรุณาพิมพ์ทีละจุดผลิต");
  return new File([value],"wana-print-job.txt",{type:"text/plain"});
 }
 function download(file){
  const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function mount({area,canPrint,report}){
  const $=id=>document.getElementById(id),panel=$("wanaDirectPanel");if(!panel)return null;
  const ip=$("wanaDirectIp"),dots=$("wanaDirectDots"),cut=$("wanaDirectCut"),save=$("wanaDirectSave"),share=$("wanaDirectShare"),downloadButton=$("wanaDirectDownload"),feedback=$("wanaDirectStatus");
  let config=readProfile(),busy=false;
  const msg=t=>{feedback.textContent=t;};
  const sheets=()=>Array.from(area.querySelectorAll(".wana-print-sheet"));
  function update(){const ready=canPrint()&&sheets().length>0;panel.hidden=!ready;share.disabled=downloadButton.disabled=!ready||busy||!config.ip;}
  function fill(){ip.value=config.ip;dots.value=String(config.dots);cut.checked=config.cut;msg(config.ip?"เครื่องที่เลือก: "+config.ip+":9100 · "+config.dots+" dots":"กำหนด IP ของเครื่องพิมพ์ก่อนใช้งาน");update();}
  save.onclick=()=>{if(!canPrint())return;try{config=writeProfile({ip:ip.value.trim(),dots:Number(dots.value),cut:cut.checked});fill();msg("บันทึกในอุปกรณ์นี้แล้ว · ต้องอนุญาต IP เดียวกันในตัวช่วย iPad");}catch(e){msg(e.message);}};
  async function transfer(useShare){
   if(busy||!canPrint())return;
   busy=true;update();
   try{
    const file=makeJob(sheets(),config);
    if(useShare&&typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&navigator.canShare({files:[file]})){
     await navigator.share({files:[file],title:"WANA Print Connect"});msg("ส่งต่อไฟล์แล้ว — ตรวจผลใน WANA Print Connect และเครื่องพิมพ์จริง");
     if(report)report("ยังไม่ได้ยืนยันว่ากระดาษออกจากเครื่องพิมพ์");
    }else{download(file);msg("บันทึกไฟล์งานแล้ว เปิดจาก Files แล้วแชร์เข้า Shortcut WANA Print");}
   }catch(e){msg(e?.name==="AbortError"?"ยกเลิกการแชร์แล้ว":e?.message||"ส่งต่องานไม่สำเร็จ");}
   finally{busy=false;update();}
  }
  share.onclick=()=>void transfer(true);downloadButton.onclick=()=>void transfer(false);
  fill();return {refresh(){update();}};
 }
 return Object.freeze({validIp,drawSheet,makeJob,mount});
})();