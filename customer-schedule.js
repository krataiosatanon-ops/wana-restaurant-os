"use strict";
window.WanaCustomerSchedule=(()=>{
 const KEY="wana-customer-preview-delivery-v1";
 const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
 const labels=["อาทิตย์","จันทร์","อังคาร","พุธ","พฤหัสบดี","ศุกร์","เสาร์"];
 const blank=()=>({enabled:false,days:Object.fromEntries(days.map(d=>[d,[]]))});
 function validate(value){
  if(!value||typeof value.enabled!=="boolean"||!value.days)throw Error("ข้อมูลการตั้งค่าไม่ถูกต้อง");
  const result=blank();result.enabled=value.enabled;
  for(const day of days){
   const ranges=value.days[day];if(!Array.isArray(ranges)||ranges.length>12)throw Error("จำนวนช่วงเวลาไม่ถูกต้อง");
   const sorted=ranges.map(r=>{
    if(!r||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.end)||r.start>=r.end)throw Error("เวลาเริ่มต้องก่อนเวลาสิ้นสุดภายในวันเดียวกัน (วัน"+labels[days.indexOf(day)]+")");
    return {start:r.start,end:r.end};
   }).sort((a,b)=>a.start.localeCompare(b.start));
   for(let i=1;i<sorted.length;i++)if(sorted[i].start<sorted[i-1].end)throw Error("ช่วงเวลาทับซ้อนกัน (วัน"+labels[days.indexOf(day)]+")");
   result.days[day]=sorted;
  }
  if(result.enabled&&!days.some(day=>result.days[day].length))throw Error("กรุณากำหนดช่วงเวลารับจัดส่งอย่างน้อยหนึ่งช่วง");
  return result;
 }
 function load(){try{return validate(JSON.parse(localStorage.getItem(KEY)));}catch{return blank();}}
 function save(v){const checked=validate(v);localStorage.setItem(KEY,JSON.stringify(checked));return checked;}
 function status(schedule=load(),now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Bangkok",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
  const hhmm=parts.hour+":"+parts.minute, ranges=schedule.days[parts.weekday]||[];
  const open=schedule.enabled&&ranges.some(r=>r.start<=hhmm&&hhmm<r.end);
  const text=!schedule.enabled?"ยังไม่เปิดรับจัดส่ง":!ranges.length?"วันนี้ไม่เปิดรับจัดส่ง":(open?"เปิดรับจัดส่ง":"นอกเวลารับจัดส่ง")+" · วันนี้ "+ranges.map(r=>r.start+"–"+r.end).join(", ")+" น.";
  return {open,text};
 }
 return Object.freeze({days,labels,blank,load,save,status,validate,KEY});
})();