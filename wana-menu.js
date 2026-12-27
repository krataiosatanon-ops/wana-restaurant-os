"use strict";
window.createWanaMenu = function({request, getToken}){
  const $=id=>document.getElementById(id);
  const root=$("menuPanel");
  let stores=[], cats=[], items=[], stations=[], groups=[], choices=[], selected="", editId=null, version=0, busy=false;
  const status=t=>{$("menuStatus").textContent=t;};
  const make=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
  const option=(value,label)=>{const x=make("option",label);x.value=value;return x;};
  const current=()=>stores.find(s=>s.id===selected);
  const canWrite=()=>!!current()?.write;
  function options(el,rows,blank){
    el.replaceChildren();
    if(blank!==undefined)el.append(option("",blank));
    rows.forEach(x=>el.append(option(x.id,x.name)));
  }
  function resetEditor(){
    editId=null;$("menuItemForm").reset();$("menuEditorTitle").textContent="เพิ่มเมนูอาหาร";
    $("menuActive").checked=true;options($("menuCategory"),cats.filter(x=>x.active),"เลือกหมวดหมู่");
    $("menuCancel").hidden=true;
  }
  function sync(){
    $("menuItemForm").hidden=!canWrite();$("menuMasterForms").hidden=!canWrite();
    $("menuReadOnly").hidden=canWrite();
    $("menuStore").disabled=busy;
    for(const id of ["menuItemForm","menuCategoryForm","menuStationForm"]){
      for(const x of $(id).querySelectorAll("input,button,textarea,select"))x.disabled=busy||!canWrite();
    }
    $("menuSave").disabled=busy||!canWrite()||!cats.some(c=>c.active);
    $("menuReload").disabled=busy; if(optionUI)optionUI.sync();
  }
  async function api(table,params={},method="GET",body){
    const token=getToken();
    if(!token||!selected)throw new Error("No session");
    return request("/rest/v1/"+table+"?"+new URLSearchParams(params),{method,body,token,prefer:method!=="GET"?"return=representation":undefined,signal:AbortSignal.timeout(15000)});
  }
  function render(){
    const filter=$("menuFilter").value, search=$("menuSearch").value.trim().toLocaleLowerCase("th");
    const categoryMap=new Map(cats.map(c=>[c.id,c]));
    const stationMap=new Map(stations.map(s=>[s.id,s]));
    const shown=items.filter(i=>(!filter||i.category_id===filter)&&i.name.toLocaleLowerCase("th").includes(search));
    $("menuCount").textContent=items.length+" เมนู · เปิดขาย "+items.filter(i=>i.active).length+" · ปิดขาย "+items.filter(i=>!i.active).length;
    const target=$("menuList");target.replaceChildren();
    if(!shown.length){target.append(make("p",items.length?"ไม่พบรายการที่ค้นหา":"ยังไม่มีเมนูอาหารจริง กรุณาเพิ่มหมวดหมู่และเมนู"));return;}
    shown.forEach(i=>{
      const card=make("article");card.className="menu-card";
      const c=categoryMap.get(i.category_id);
      card.append(make("strong",i.name),make("p",Number(i.price).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท"));
      card.append(make("small",(c?.name||"ไม่พบหมวดหมู่")+" · "+(stationMap.get(c?.station_id)?.name||"ยังไม่กำหนดจุดผลิต")));
      card.append(make("p",i.active?"เปิดขาย":"ปิดขาย"));
      if(i.description)card.append(make("p",i.description));
      if(i.image_url){card.append(make("small","มีลิงก์รูปภาพ"));}
      if(canWrite()){
        const edit=make("button","แก้ไข");edit.type="button";edit.disabled=busy;edit.addEventListener("click",()=>startEdit(i));
        const toggle=make("button",i.active?"ปิดขาย":"เปิดขาย");toggle.type="button";toggle.disabled=busy;toggle.addEventListener("click",()=>void changeItem(i,{active:!i.active}));
        card.append(edit,toggle);
      }
      target.append(card);
    });
  }
  async function load(){
    if(!getToken()||!selected)return;
    const v=++version, store=selected;busy=true;sync();status("กำลังโหลดข้อมูลจริง...");
    try{
      const scope={store_id:"eq."+store};
      const [c,i,s,g,o]=await Promise.all([
        api("menu_categories",{...scope,select:"id,name,station_id,sort_order,active",order:"sort_order.asc,name.asc"}),
        api("menu_items",{...scope,select:"id,category_id,name,price,description,image_url,active",order:"name.asc"}),
        api("kitchen_stations",{...scope,select:"id,name,active",order:"name.asc"}),
        api("menu_option_groups",{...scope,select:"id,menu_item_id,name,min_choices,max_choices",order:"created_at.asc"}),
        api("menu_options",{...scope,select:"id,group_id,name,price_delta,active",order:"created_at.asc"})
      ]);
      if(v!==version||!getToken())return;
      cats=c;items=i;stations=s;groups=g;choices=o;
      const filter=$("menuFilter").value;options($("menuFilter"),cats,"ทุกหมวดหมู่");
      if(cats.some(x=>x.id===filter))$("menuFilter").value=filter;
      options($("menuStation"),stations.filter(x=>x.active),"ยังไม่กำหนดจุดผลิต");
      resetEditor();optionUI?.refresh();status("เชื่อมข้อมูล Supabase แล้ว");
    }catch{if(v===version){cats=[];items=[];stations=[];groups=[];choices=[];optionUI?.clear();options($("menuFilter"),[],"ทุกหมวดหมู่");options($("menuStation"),[],"ยังไม่กำหนดจุดผลิต");resetEditor();status("โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและสิทธิ์");}}
    finally{if(v===version){busy=false;sync();render();}}
  }
  function startEdit(i){
    if(busy||!canWrite())return;
    editId=i.id;$("menuEditorTitle").textContent="แก้ไขเมนู";
    options($("menuCategory"),cats.filter(c=>c.active||c.id===i.category_id),"เลือกหมวดหมู่");
    $("menuCategory").value=i.category_id;$("menuName").value=i.name;$("menuPrice").value=i.price;
    $("menuDescription").value=i.description||"";$("menuImage").value=i.image_url||"";$("menuActive").checked=i.active;
    $("menuCancel").hidden=false;$("menuName").focus();sync();
  }
  async function write(table,id,body){
    if(busy||!canWrite()||!getToken())return;
    const v=version, store=selected;
    busy=true;sync();render();status("กำลังบันทึก...");
    try{
      const result=id?await api(table,{id:"eq."+id,store_id:"eq."+store},"PATCH",body):await api(table,{},"POST",{...body,store_id:store});
      if(v!==version||!getToken())return;
      if(!Array.isArray(result)||result.length!==1)throw new Error("Not saved");
      window.dispatchEvent(new Event("wana:menu-changed"));
      $("menuCategoryForm").reset();$("menuStationForm").reset();
      await load();
      if(selected===store&&getToken()&&version===v+1&&$("menuStatus").textContent==="เชื่อมข้อมูล Supabase แล้ว")status("บันทึกข้อมูลจริงแล้ว");
    }catch{if(v===version)status("ยังยืนยันการบันทึกไม่ได้ กรุณาโหลดข้อมูลอีกครั้งก่อนลองใหม่");}
    finally{if(v===version){busy=false;sync();render();}}
  }
  function changeItem(i,body){if(!canWrite()||busy)return;return write("menu_items",i.id,body);}
  $("menuItemForm").addEventListener("submit",event=>{
    event.preventDefault();if(busy||!canWrite())return;
    const name=$("menuName").value.trim(), raw=$("menuPrice").value, price=Number(raw),category_id=$("menuCategory").value;
    const image=$("menuImage").value.trim();
    if(!name||raw===""||!/^\d+(\.\d{1,2})?$/.test(raw)||!Number.isFinite(price)||price<0||price>999999.99||!cats.some(c=>c.id===category_id&&(c.active||items.find(i=>i.id===editId)?.category_id===c.id))){status("กรุณาตรวจชื่อ ราคา และหมวดหมู่");return;}
    if(image){try{const u=new URL(image);if(u.protocol!=="https:"||u.username||u.password)throw new Error();}catch{status("ลิงก์รูปภาพต้องเป็น HTTPS ที่ถูกต้อง");return;}}
    void write("menu_items",editId,{name,price,category_id,description:$("menuDescription").value.trim()||null,image_url:image||null,active:$("menuActive").checked});
  });
  $("menuCategoryForm").addEventListener("submit",event=>{
    event.preventDefault();const name=$("menuCategoryName").value.trim(), station_id=$("menuStation").value||null;
    if(!name||cats.some(c=>c.name.toLocaleLowerCase("th")===name.toLocaleLowerCase("th"))){status("กรุณาใช้ชื่อหมวดหมู่ที่ไม่ซ้ำ");return;}
    if(station_id&&!stations.some(s=>s.active&&s.id===station_id))return;
    void write("menu_categories",null,{name,station_id});
  });
  $("menuStationForm").addEventListener("submit",event=>{
    event.preventDefault();const name=$("menuStationName").value.trim();
    if(!name||stations.some(s=>s.name.toLocaleLowerCase("th")===name.toLocaleLowerCase("th"))){status("กรุณาใช้ชื่อจุดผลิตที่ไม่ซ้ำ");return;}
    void write("kitchen_stations",null,{name});
  });
  $("menuCancel").addEventListener("click",()=>{resetEditor();sync();});
  $("menuReload").addEventListener("click",()=>{if(!busy)void load();});
  $("menuFilter").addEventListener("change",render);
  $("menuSearch").addEventListener("input",render);
  $("menuStore").addEventListener("change",()=>{selected=$("menuStore").value;cats=[];items=[];stations=[];groups=[];choices=[];optionUI?.clear();resetEditor();void load();});
  const optionUI=typeof window.createWanaOptions==="function"?window.createWanaOptions({getData:()=>({items,groups,choices,busy,canWrite:canWrite()}),write,status}):null;
  return {
    open(allowed){stores=allowed.filter(s=>s.read);options($("menuStore"),stores);selected=stores[0]?.id||"";root.hidden=!selected;if(selected)void load();},
    clear(){version++;busy=false;stores=[];cats=[];items=[];stations=[];groups=[];choices=[];optionUI?.clear();selected="";root.hidden=true;$("menuSearch").value="";options($("menuStore"),[]);options($("menuFilter"),[],"ทุกหมวดหมู่");options($("menuStation"),[],"ยังไม่กำหนดจุดผลิต");$("menuCategoryForm").reset();$("menuStationForm").reset();resetEditor();$("menuList").replaceChildren();$("menuCount").textContent="";status("");}
  };
};