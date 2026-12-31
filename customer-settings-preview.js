"use strict";
(()=>{
 const S=window.WanaCustomerSchedule,$=id=>document.getElementById(id),el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 let model=S.load();
 const savedStatus=()=>{$("currentStatus").textContent="สถานะจากค่าที่บันทึก: "+S.status().text;};
 function render(){
  $("enabled").checked=model.enabled;
  $("dayList").replaceChildren();
  const indices=[1,2,3,4,5,6,0];
  for(const i of indices){
   const day=S.days[i],label="วัน"+S.labels[i],row=el("div","day"),windows=el("div","windows");
   row.append(el("div","day-name",label),windows);
   const ranges=model.days[day];
   if(!ranges.length)windows.append(el("span","settings-desc","ปิดรับจัดส่ง"));
   ranges.forEach((range,index)=>{
    const line=el("div","window"),start=el("input"),end=el("input"),remove=el("button","secondary danger","ลบ");
    start.type=end.type="time";start.value=range.start;end.value=range.end;start.setAttribute("aria-label",label+" ช่วง "+(index+1)+" เวลาเริ่ม");end.setAttribute("aria-label",label+" ช่วง "+(index+1)+" เวลาสิ้นสุด");
    start.oninput=()=>{range.start=start.value;$("message").textContent="มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก";};end.oninput=()=>{range.end=end.value;$("message").textContent="มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก";};
    remove.type="button";remove.setAttribute("aria-label","ลบ "+label+" ช่วง "+(index+1));remove.onclick=()=>{ranges.splice(index,1);render();};
    line.append(start,el("span","","ถึง"),end,remove);windows.append(line);
   });
   const add=el("button","secondary","+ เพิ่มช่วงเวลา");add.type="button";add.disabled=ranges.length>=12;add.onclick=()=>{ranges.push({start:"11:00",end:"14:00"});render();$("message").textContent="มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก";};windows.append(add);$("dayList").append(row);
  }
  savedStatus();
 }
 $("enabled").onchange=()=>{model.enabled=$("enabled").checked;$("message").textContent="มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก";};
 $("saveSchedule").onclick=()=>{try{model=S.save(model);render();$("message").textContent="บันทึกการตั้งค่าตัวอย่างแล้ว ✓ ลองเปิดหน้าลูกค้าในเบราว์เซอร์เดียวกัน";}catch(e){$("message").textContent=e.message||"ไม่สามารถบันทึกได้";}};
 $("resetSchedule").onclick=()=>{model=S.blank();render();$("message").textContent="ล้างตารางในหน้าจอแล้ว กดบันทึกเพื่อยืนยัน";};
 render();
})();