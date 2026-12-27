"use strict";
window.createWanaOptions=function({getData,write,status}){
  const $=id=>document.getElementById(id), root=$("menuPanel");
  const section=document.createElement("section");
  section.innerHTML=`<hr><h2>ตัวเลือกอาหารและราคาเพิ่มเติม</h2>
<p>เลือกเมนูที่บันทึกแล้ว จากนั้นตั้งกลุ่ม เช่น ความหวาน ท็อปปิ้ง หรือเครื่องเคียง</p>
<label for="modItem">เมนูอาหาร</label><select id="modItem"></select>
<div id="modDetails" hidden>
<div id="modEditors" class="menu-layout">
<form id="modGroupForm" class="menu-card"><h3 id="modGroupTitle">เพิ่มกลุ่มตัวเลือก</h3>
<label for="modGroupName">ชื่อกลุ่ม</label><input id="modGroupName" maxlength="100" required placeholder="เช่น ระดับความหวาน">
<label for="modMin">ต้องเลือกอย่างน้อย</label><input id="modMin" type="number" min="0" max="30" step="1" value="0" required>
<label for="modMax">เลือกได้สูงสุด</label><input id="modMax" type="number" min="1" max="30" step="1" value="1" required>
<button type="submit">บันทึกกลุ่ม</button><button id="modGroupCancel" type="button" hidden>ยกเลิก</button></form>
<form id="modChoiceForm" class="menu-card"><h3 id="modChoiceTitle">เพิ่มตัวเลือก</h3>
<label for="modGroup">กลุ่มตัวเลือก</label><select id="modGroup" required></select>
<label for="modChoiceName">ชื่อตัวเลือก</label><input id="modChoiceName" maxlength="100" required placeholder="เช่น เพิ่มไข่ดาว">
<label for="modPrice">ราคาเพิ่ม (บาท)</label><input id="modPrice" type="number" min="0" max="999999.99" step="0.01" value="0" required>
<label class="menu-check"><input id="modActive" type="checkbox" checked>เปิดใช้งาน</label>
<button type="submit">บันทึกตัวเลือก</button><button id="modChoiceCancel" type="button" hidden>ยกเลิก</button></form></div>
<div id="modList"></div>
<div class="menu-card"><h3>ทดลองเลือกอาหาร (ไม่บันทึกออเดอร์)</h3><div id="modPreview"></div>
<label for="modNote">หมายเหตุถึงครัว</label><textarea id="modNote" maxlength="300" rows="2" placeholder="เช่น ไม่ใส่ผัก หรือแยกน้ำแข็ง"></textarea>
<p id="modTotal" aria-live="polite"></p><p id="modValidation" aria-live="polite"></p>
<button id="modCheck" type="button">ตรวจตัวเลือกและสรุปรายการทดลอง</button><p id="modSummary" aria-live="polite"></p>
</div></div>`;
  root.append(section);
  let groupEdit=null,choiceEdit=null;
  const current=()=>getData().items.find(x=>x.id===$("modItem").value);
  const itemGroups=()=>getData().groups.filter(x=>x.menu_item_id===current()?.id);
  const groupChoices=id=>getData().choices.filter(x=>x.group_id===id);
  const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  const opt=(id,label)=>{const e=make("option",label);e.value=id;return e;};
  function fill(select,rows,placeholder){
    const prev=select.value;select.replaceChildren(opt("",placeholder));
    rows.forEach(r=>select.append(opt(r.id,r.name)));
    if(rows.some(r=>r.id===prev))select.value=prev;
  }
  function resetGroup(){groupEdit=null;$("modGroupForm").reset();$("modGroupTitle").textContent="เพิ่มกลุ่มตัวเลือก";$("modGroupCancel").hidden=true;}
  function resetChoice(){choiceEdit=null;const group=$("modGroup").value;$("modChoiceForm").reset();$("modChoiceTitle").textContent="เพิ่มตัวเลือก";$("modChoiceCancel").hidden=true;if(itemGroups().some(x=>x.id===group))$("modGroup").value=group;}
  function sync(){
    const {busy,canWrite}=getData();$("modItem").disabled=busy;
    $("modEditors").hidden=!canWrite;
    for(const form of [$("modGroupForm"),$("modChoiceForm")])for(const el of form.querySelectorAll("input,button,select"))el.disabled=busy||!canWrite;
    if(!itemGroups().length)for(const el of $("modChoiceForm").querySelectorAll("input,button,select"))el.disabled=true;
    for(const el of $("modList").querySelectorAll("button"))el.disabled=busy||!canWrite;
  }
  const money=n=>n.toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท";
  function calc(summary=false){
    const item=current();if(!item)return;
    let cents=Math.round(Number(item.price)*100),errors=[],picked=[];
    for(const g of itemGroups()){
      const inputs=[...$("modPreview").querySelectorAll("input")].filter(x=>x.dataset.group===g.id&&x.checked);
      const valid=inputs.map(x=>groupChoices(g.id).find(o=>o.id===x.value&&o.active)).filter(Boolean);
      if(valid.length<g.min_choices||valid.length>g.max_choices)errors.push(g.name+" ต้องเลือก "+g.min_choices+"–"+g.max_choices+" รายการ");
      for(const o of valid){cents+=Math.round(Number(o.price_delta)*100);picked.push(g.name+": "+o.name);}
    }
    $("modTotal").textContent="ราคารวมต่อจาน "+money(cents/100);
    $("modValidation").textContent=errors.length?errors.join(" · "):"จำนวนตัวเลือกถูกต้อง";
    $("modSummary").textContent=summary&&!errors.length?[item.name,...picked,$("modNote").value.trim()?"หมายเหตุ: "+$("modNote").value.trim():"","รวม "+money(cents/100)].filter(Boolean).join(" · "):"";
  }
  function render(){
    const item=current(),list=$("modList"),preview=$("modPreview");list.replaceChildren();preview.replaceChildren();
    $("modDetails").hidden=!item;if(!item)return;
    const groups=itemGroups();fill($("modGroup"),groups,"เลือกกลุ่ม");
    if(!groups.length)list.append(make("p","ยังไม่มีกลุ่มตัวเลือกสำหรับเมนูนี้"));
    for(const g of groups){
      const card=make("article");card.className="menu-card";
      card.append(make("strong",g.name),make("p",(g.min_choices?"บังคับเลือก":"ไม่บังคับเลือก")+" · "+g.min_choices+"–"+g.max_choices+" รายการ"));
      if(getData().canWrite){
        const e=make("button","แก้ไขกลุ่ม");e.type="button";e.onclick=()=>{if(getData().busy)return;groupEdit=g.id;$("modGroupTitle").textContent="แก้ไขกลุ่ม";$("modGroupName").value=g.name;$("modMin").value=g.min_choices;$("modMax").value=g.max_choices;$("modGroupCancel").hidden=false;$("modGroupName").focus();};card.append(e);
      }
      const field=make("fieldset");field.className="menu-card";field.append(make("legend",g.name+" ("+g.min_choices+"–"+g.max_choices+")"));
      const opts=groupChoices(g.id);if(opts.filter(o=>o.active).length<g.min_choices)field.append(make("p","ตัวเลือกที่เปิดใช้งานมีไม่พอตามเงื่อนไข"));
      for(const o of opts){
        const row=make("div");row.append(make("p",o.name+" · "+money(Number(o.price_delta))+" · "+(o.active?"เปิด":"ปิด")));
        if(getData().canWrite){
          const e=make("button","แก้ไข");e.type="button";e.onclick=()=>{if(getData().busy)return;choiceEdit=o.id;$("modChoiceTitle").textContent="แก้ไขตัวเลือก";$("modGroup").value=g.id;$("modChoiceName").value=o.name;$("modPrice").value=o.price_delta;$("modActive").checked=o.active;$("modChoiceCancel").hidden=false;$("modChoiceName").focus();};
          const t=make("button",o.active?"ปิด":"เปิด");t.type="button";t.onclick=()=>void write("menu_options",o.id,{active:!o.active});row.append(e,t);
        }
        card.append(row);
        if(o.active){
          const label=make("label");label.className="menu-check";const input=make("input");
          input.type="checkbox";input.value=o.id;input.dataset.group=g.id;
          input.onchange=()=>{if(input.checked&&[...field.querySelectorAll("input:checked")].length>g.max_choices){if(g.max_choices===1){for(const el of field.querySelectorAll("input:checked"))if(el!==input)el.checked=false;}else{input.checked=false;}}calc();};
          label.append(input,document.createTextNode(o.name+" (+"+money(Number(o.price_delta))+")"));field.append(label);
        }
      }
      list.append(card);preview.append(field);
    }
    $("modNote").value="";calc();sync();
  }
  $("modItem").onchange=()=>{resetGroup();resetChoice();render();};
  $("modGroupCancel").onclick=resetGroup;$("modChoiceCancel").onclick=resetChoice;
  $("modGroupForm").onsubmit=e=>{
    e.preventDefault();const item=current(),name=$("modGroupName").value.trim(),min=Number($("modMin").value),max=Number($("modMax").value);
    if(!item||!name||!Number.isInteger(min)||!Number.isInteger(max)||min<0||max<Math.max(1,min)||max>30||itemGroups().some(g=>g.id!==groupEdit&&g.name.toLocaleLowerCase("th")===name.toLocaleLowerCase("th"))){status("ตรวจสอบชื่อกลุ่มและจำนวนตัวเลือก");return;}
    void write("menu_option_groups",groupEdit,{menu_item_id:item.id,name,min_choices:min,max_choices:max});
  };
  $("modChoiceForm").onsubmit=e=>{
    e.preventDefault();const group=$("modGroup").value,name=$("modChoiceName").value.trim(),raw=$("modPrice").value,price=Number(raw);
    if(!itemGroups().some(g=>g.id===group)||!name||!/^\d+(\.\d{1,2})?$/.test(raw)||price<0||price>999999.99||groupChoices(group).some(o=>o.id!==choiceEdit&&o.name.toLocaleLowerCase("th")===name.toLocaleLowerCase("th"))){status("ตรวจสอบกลุ่ม ชื่อตัวเลือก และราคาเพิ่ม");return;}
    void write("menu_options",choiceEdit,{group_id:group,name,price_delta:price,active:$("modActive").checked});
  };
  $("modCheck").onclick=()=>calc(true);$("modNote").oninput=()=>calc();
  return {sync,refresh(){fill($("modItem"),getData().items,"เลือกเมนู");resetGroup();resetChoice();render();},clear(){resetGroup();resetChoice();$("modItem").replaceChildren(opt("","เลือกเมนู"));$("modGroup").replaceChildren();$("modList").replaceChildren();$("modPreview").replaceChildren();$("modNote").value="";$("modTotal").textContent="";$("modValidation").textContent="";$("modSummary").textContent="";$("modDetails").hidden=true;}};
};