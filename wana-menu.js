"use strict";
window.createWanaMenu = function({request, getToken, uploadMenuPhoto}){
  const $=id=>document.getElementById(id);
  const root=$("menuPanel");
  let menuTab="products",pendingStore=null;
  const menuTabs=[...$("menuTabs").querySelectorAll("[data-menu-tab]")];
  function showMenuTab(key,focus=false){
    const selectedTab=menuTabs.find(b=>b.dataset.menuTab===key&&!b.disabled&&!b.hidden);
    if(!selectedTab)return;
    menuTab=key;
    for(const b of menuTabs){const active=b===selectedTab;b.setAttribute("aria-selected",String(active));b.tabIndex=active?0:-1;$(b.getAttribute("aria-controls")).hidden=!active;}
    if(focus)selectedTab.focus();
  }
  for(const b of menuTabs){
    b.addEventListener("click",()=>showMenuTab(b.dataset.menuTab));
    b.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;const active=menuTabs.filter(x=>!x.disabled&&!x.hidden),at=active.indexOf(b);if(at<0)return;e.preventDefault();const next=e.key==="Home"?0:e.key==="End"?active.length-1:(at+(e.key==="ArrowRight"?1:-1)+active.length)%active.length;showMenuTab(active[next].dataset.menuTab,true);});
  }
  showMenuTab(menuTab);
  let stores=[], cats=[], items=[], stations=[], groups=[], choices=[], selected="", editId=null, categoryEditId=null, version=0, busy=false;
  const status=t=>{$("menuStatus").textContent=t;};
  const make=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
  const option=(value,label)=>{const x=make("option",label);x.value=value;return x;};
  const current=()=>stores.find(s=>s.id===selected);
  const canWrite=()=>!!current()?.write;
  const canCreateStore=()=>stores.some(s=>s.storeCreate===true);
  const category=id=>cats.find(c=>c.id===id);
  const children=id=>id?cats.filter(c=>c.parent_id===id):[];
  const categoryRoot=c=>c?.parent_id?category(c.parent_id):c;
  const categoryAvailable=c=>!!c?.active&&(!c.parent_id||!!category(c.parent_id)?.active&&!category(c.parent_id)?.parent_id);
  const categoryLabel=c=>c.name+(!c.active?" (ปิดใช้งาน)":c.parent_id&&!categoryAvailable(c)?" (หมวดหลักปิดใช้งาน)":"");
  const originalItem=()=>items.find(i=>i.id===editId);
  const originalCategory=()=>category(categoryEditId);
  let savedImage=null,pendingImage=null,pendingUploadUrl=null,previewUrl=null,imageBusy=false,imageGeneration=0;
  const photoPrefix="https://mmichtgmmtcntvashekb.supabase.co/storage/v1/object/public/wana-menu-images/";
  function safePhoto(url){
    if(typeof url!=="string"||!url.startsWith(photoPrefix))return false;
    const p=url.slice(photoPrefix.length).split("/");
    return p.length===2&&/^[0-9a-f-]{36}$/.test(p[0])&&p[1].endsWith(".jpg")&&/^[0-9a-f-]{36}$/.test(p[1].slice(0,-4));
  }
  function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;}
  function clearPhotoFiles(){$("menuImageFile").value="";$("menuCameraFile").value="";}
  const generatedPreview=make("div");generatedPreview.id="menuGeneratedPreview";generatedPreview.hidden=true;
  $("menuImagePreview").insertAdjacentElement("afterend",generatedPreview);
  function showPhoto(message){
    const generated=!previewUrl&&window.WanaMenuPhotos?.parse(savedImage)?.kind==="generated";
    const img=$("menuImagePreview"),src=previewUrl||(!generated&&safePhoto(savedImage)?savedImage:null);
    img.hidden=!src;if(src)img.src=src;else img.removeAttribute("src");
    generatedPreview.replaceChildren();generatedPreview.hidden=!generated;
    if(generated)generatedPreview.append(window.WanaMenuPhotos.create(savedImage,$("menuName").value||"ภาพตัวอย่างสินค้า","wana-menu-image"));
    $("menuImageRemove").hidden=!savedImage&&!pendingImage;
    $("menuImageStatus").textContent=message|| (pendingImage?"พร้อมบันทึกรูปใหม่":generated?"ภาพประกอบที่สร้างด้วย AI · เปลี่ยนเป็นภาพของร้านได้":savedImage?"มีรูปเดิมอยู่ในเมนู":"ยังไม่มีรูป");
  }
  function resetPhoto(url=null){
    imageGeneration++;imageBusy=false;clearPreview();clearPhotoFiles();
    savedImage=url;pendingImage=null;pendingUploadUrl=null;showPhoto();
  }
  async function preparePhoto(file){
    if(!file||!canWrite()||busy)return;
    if(file.size<1||file.size>30*1024*1024||file.type&&!file.type.startsWith("image/")){clearPhotoFiles();showPhoto("เลือกไฟล์ภาพขนาดไม่เกิน 30 MB");return;}
    const generation=++imageGeneration;imageBusy=true;sync();showPhoto("กำลังย่อรูป...");
    let source=null;
    try{
      source=URL.createObjectURL(file);
      const img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=source;});
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>80000000)throw Error("Invalid image dimensions");
      const ratio=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas");
      ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const encode=quality=>new Promise((resolve,reject)=>canvas.toBlob(x=>x?resolve(x):reject(Error("Encode")),"image/jpeg",quality));
      let blob=await encode(.82);if(blob.size>2097152)blob=await encode(.6);if(blob.size>2097152||blob.type!=="image/jpeg")throw Error("Image too large");
      if(generation!==imageGeneration||!getToken()||!canWrite())return;
      clearPreview();pendingImage=blob;pendingUploadUrl=null;previewUrl=URL.createObjectURL(blob);
      showPhoto("พร้อมบันทึกรูปใหม่ · "+Math.max(1,Math.round(blob.size/1024))+" KB");
    }catch{if(generation===imageGeneration)showPhoto("เปิดรูปนี้ไม่ได้ กรุณาเลือกรูป JPG หรือ PNG ใหม่");}
    finally{if(source)URL.revokeObjectURL(source);if(generation===imageGeneration){imageBusy=false;clearPhotoFiles();sync();}}
  }
  $("menuImageFile").addEventListener("change",e=>void preparePhoto(e.target.files?.[0]));
  $("menuCameraFile").addEventListener("change",e=>void preparePhoto(e.target.files?.[0]));
  $("menuImageRemove").addEventListener("click",()=>{if(!busy&&!imageBusy&&canWrite()){resetPhoto(null);showPhoto("นำรูปออกเมื่อบันทึกเมนู");sync();}});
  function options(el,rows,blank){
    el.replaceChildren();
    if(blank!==undefined)el.append(option("",blank));
    rows.forEach(x=>el.append(option(x.id,x.name)));
  }
  function categoryOptions(el,rows,blank){options(el,rows.map(c=>({id:c.id,name:categoryLabel(c)})),blank);}
  function stationOptions(el,assigned=null){
    options(el,stations.filter(s=>s.active||s.id===assigned).map(s=>({id:s.id,name:s.name+(s.active?"":" (ปิดใช้งาน)")})),el.id==="menuItemStation"?"ใช้จุดผลิตตามหมวด":"ยังไม่กำหนด / กำหนดต่อเมนู");
    el.value=assigned||"";
  }
  function updateItemCategory(){
    const main=category($("menuMainCategory").value),sub=category($("menuSubcategory").value);
    $("menuCategory").value=sub&&sub.parent_id===main?.id?sub.id:main?.id||"";
    $("menuCategorySelectionNote").textContent=!main?"เลือกหมวดหลักก่อน":!categoryAvailable(category($("menuCategory").value))?"หมวดเดิมปิดใช้งานอยู่ สามารถแก้ข้อมูลเดิมได้ แต่ยังไม่แสดงขาย":children(main.id).length?"เลือกหมวดย่อย หรือเว้นว่างเพื่อเก็บเมนูในหมวดหลัก":"หมวดหลักนี้ยังไม่มีหมวดย่อย";
  }
  function itemSubcategories(assigned=""){
    const main=category($("menuMainCategory").value),old=originalItem()?.category_id;
    categoryOptions($("menuSubcategory"),children(main?.id).filter(c=>categoryAvailable(c)||c.id===old),"อยู่ในหมวดหลักนี้");
    if(children(main?.id).some(c=>c.id===assigned&&(categoryAvailable(c)||c.id===old)))$("menuSubcategory").value=assigned;
    updateItemCategory();
  }
  function itemCategories(assigned=""){
    const chosen=category(assigned),parent=categoryRoot(chosen);
    categoryOptions($("menuMainCategory"),cats.filter(c=>!c.parent_id&&(c.active||c.id===parent?.id)),"เลือกหมวดหลัก");
    $("menuMainCategory").value=parent?.id||"";
    itemSubcategories(chosen?.parent_id?chosen.id:"");
  }
  function filterOptions(mainId=$("menuFilter").value,subId=$("menuSubFilter").value){
    categoryOptions($("menuFilter"),cats.filter(c=>!c.parent_id),"ทุกหมวดหลัก");
    if(cats.some(c=>c.id===mainId&&!c.parent_id))$("menuFilter").value=mainId;
    categoryOptions($("menuSubFilter"),children($("menuFilter").value),"ทุกหมวดย่อย / รวมหมวดหลัก");
    if(children($("menuFilter").value).some(c=>c.id===subId))$("menuSubFilter").value=subId;
    $("menuSubFilter").disabled=!$("menuFilter").value||!children($("menuFilter").value).length;
  }
  function categoryEditorOptions(){
    const old=originalCategory();
    categoryOptions($("menuCategoryParent"),cats.filter(c=>!c.parent_id&&c.id!==categoryEditId&&(c.active||c.id===old?.parent_id)),"เป็นหมวดหลัก");
    $("menuCategoryParent").value=old?.parent_id||"";
    stationOptions($("menuStation"),old?.station_id);
  }
  function categoryHint(){
    const hasChildren=!!categoryEditId&&children(categoryEditId).length>0;
    $("menuCategoryHint").textContent=hasChildren?"หมวดนี้มีหมวดย่อย จึงต้องคงเป็นหมวดหลัก":$("menuCategoryParent").value?"หมวดย่อยมีจุดผลิตของตนเอง ไม่รับจุดผลิตจากหมวดหลัก":"เลือกหมวดหลักด้านบนเมื่อต้องการสร้างหรือย้ายเป็นหมวดย่อย";
    $("menuCategoryParent").disabled=busy||imageBusy||!canWrite()||hasChildren;
  }
  function resetCategoryEditor(parentId=""){
    categoryEditId=null;$("menuCategoryForm").reset();
    $("menuCategoryTitle").textContent="เพิ่มหมวดหลัก / หมวดย่อย";
    $("menuCategorySave").textContent="เพิ่มหมวดหมู่";$("menuCategoryCancel").hidden=true;
    $("menuCategoryActive").checked=true;$("menuCategorySort").value="0";
    categoryEditorOptions();
    if(cats.some(c=>c.id===parentId&&c.active&&!c.parent_id))$("menuCategoryParent").value=parentId;
    categoryHint();
  }
  function resetEditor(){
    editId=null;$("menuItemForm").reset();resetPhoto();$("menuEditorTitle").textContent="เพิ่มเมนูอาหาร";
    $("menuActive").checked=true;itemCategories();stationOptions($("menuItemStation"));
    $("menuCancel").hidden=true;
  }
  function sync(){
    $("menuItemForm").hidden=!canWrite();$("menuMasterForms").hidden=!canWrite();$("menuStationForm").hidden=!canWrite();
    $("menuStoreForm").hidden=!canCreateStore();$("menuStorePermissionNote").hidden=canCreateStore();
    $("menuNewStoreName").disabled=busy||imageBusy||!canCreateStore();$("menuNewStoreName").readOnly=!!pendingStore;$("menuCreateStore").disabled=busy||imageBusy||!canCreateStore();
    $("menuCreateStore").textContent=pendingStore?"ตรวจสอบ / ลองบันทึกร้านเดิมอีกครั้ง":"บันทึกร้านค้าใหม่";
    for(const b of menuTabs)b.disabled=busy||imageBusy;
    $("menuReadOnly").hidden=canWrite();
    $("menuStore").disabled=busy||imageBusy;
    for(const id of ["menuItemForm","menuCategoryForm","menuStationForm"]){
      for(const x of $(id).querySelectorAll("input,button,textarea,select"))x.disabled=busy||imageBusy||!canWrite();
    }
    $("menuSave").disabled=busy||imageBusy||!canWrite()||!cats.some(c=>categoryAvailable(c)||c.id===originalItem()?.category_id);
    $("menuSubcategory").disabled=busy||imageBusy||!canWrite()||!$("menuMainCategory").value||$("menuSubcategory").options.length<2;
    categoryHint();
    for(const id of ["menuImageFile","menuCameraFile","menuImageRemove"])$(id).disabled=busy||imageBusy||!canWrite();
    $("menuReload").disabled=busy||imageBusy; if(optionUI)optionUI.sync();
  }
  async function api(table,params={},method="GET",body){
    const token=getToken();
    if(!token||!selected)throw new Error("No session");
    return request("/rest/v1/"+table+"?"+new URLSearchParams(params),{method,body,token,prefer:method!=="GET"?"return=representation":undefined,signal:AbortSignal.timeout(15000)});
  }
  function renderCategoryTree(){
    const tree=$("menuCategoryTree");tree.replaceChildren();
    if(!cats.length){tree.append(make("p","ยังไม่มีหมวดหมู่ กรุณาเพิ่มหมวดหลักก่อน"));return;}
    const stationMap=new Map(stations.map(s=>[s.id,s]));
    function row(c){
      const out=make("div");out.className="wana-category-row";out.dataset.categoryId=c.id;
      const detail=make("div"),count=items.filter(i=>i.category_id===c.id).length;
      const total=c.parent_id?count:items.filter(i=>i.category_id===c.id||category(i.category_id)?.parent_id===c.id).length;
      detail.append(make("strong",c.name),make("small",(c.parent_id?"หมวดย่อย":"หมวดหลัก")+" · "+(c.parent_id?count+" เมนู":"รวม "+total+" เมนู · อยู่ในหมวดหลัก "+count+" เมนู")+" · ลำดับ "+(c.sort_order??0)));
      const station=stationMap.get(c.station_id);
      detail.append(make("small","จุดผลิต: "+(station?station.name+(station.active?"":" (ปิดใช้งาน)"):"ยังไม่กำหนด")+" · "+(categoryAvailable(c)?"เปิดใช้งาน":!c.active?"ปิดใช้งาน":"พักขายตามหมวดหลัก")));
      out.append(detail);
      if(canWrite()){
        const actions=make("div");actions.className="wana-category-actions";
        const edit=make("button","แก้ไข");edit.type="button";edit.disabled=busy||imageBusy;edit.setAttribute("aria-label","แก้ไขหมวด "+c.name);edit.addEventListener("click",()=>startEditCategory(c));actions.append(edit);
        if(!c.parent_id&&c.active){const add=make("button","เพิ่มหมวดย่อย");add.type="button";add.disabled=busy||imageBusy;add.setAttribute("aria-label","เพิ่มหมวดย่อยใน "+c.name);add.addEventListener("click",()=>{if(busy||imageBusy||!canWrite())return;resetCategoryEditor(c.id);sync();showMenuTab("categories");$("menuCategoryName").focus();});actions.append(add);}
        out.append(actions);
      }
      return out;
    }
    for(const c of cats.filter(c=>!c.parent_id)){
      const group=make("article");group.className="wana-category-group";group.append(row(c));
      if(children(c.id).length){const nested=make("div");nested.className="wana-category-children";children(c.id).forEach(child=>nested.append(row(child)));group.append(nested);}
      tree.append(group);
    }
  }
  function render(){
    const storeList=$("menuStoreList"),stationList=$("menuStationList");storeList.replaceChildren();stationList.replaceChildren();
    for(const s of stores){const card=make("article");card.className="menu-card";card.append(make("strong",s.name),make("p",s.id===selected?"ร้านที่กำลังจัดการ":"มีสิทธิ์เข้าถึง"));storeList.append(card);}
    for(const s of stations){const card=make("article");card.className="menu-card";card.append(make("strong",s.name),make("p",s.active?"เปิดใช้งาน":"ปิดใช้งาน"));stationList.append(card);}
    if(!stations.length)stationList.append(make("p","ยังไม่มีจุดผลิต กรุณาเพิ่มจุดผลิตของร้าน"));
    renderCategoryTree();
    const filter=$("menuFilter").value, subFilter=$("menuSubFilter").value, search=$("menuSearch").value.trim().toLocaleLowerCase("th");
    const categoryMap=new Map(cats.map(c=>[c.id,c]));
    const stationMap=new Map(stations.map(s=>[s.id,s]));
    const shown=items.filter(i=>(!filter||i.category_id===filter||categoryMap.get(i.category_id)?.parent_id===filter)&&(!subFilter||i.category_id===subFilter)&&i.name.toLocaleLowerCase("th").includes(search));
    $("menuCount").textContent=items.length+" เมนู · เปิดขาย "+items.filter(i=>i.active).length+" · ปิดขายชั่วคราว "+items.filter(i=>!i.active).length;
    const target=$("menuList");target.replaceChildren();
    if(!shown.length){target.append(make("p",items.length?"ไม่พบรายการที่ค้นหา":"ยังไม่มีเมนูอาหารจริง กรุณาเพิ่มหมวดหมู่และเมนู"));return;}
    shown.forEach(i=>{
      const card=make("article");card.className="menu-card";
      const c=categoryMap.get(i.category_id);
      const parent=categoryMap.get(c?.parent_id),station=stationMap.get(i.station_id||c?.station_id);
      card.append(make("strong",i.name),make("p",Number(i.price).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2})+" บาท"));
      card.append(make("small",(parent?parent.name+" / ":"")+(c?.name||"ไม่พบหมวดหมู่")+" · "+(station?.name||"ยังไม่กำหนดจุดผลิต")+(i.station_id?" (กำหนดเฉพาะเมนู)":"")));
      card.append(make("p",!i.active?"ไม่พร้อมขาย (ปิดชั่วคราว)":!categoryAvailable(c)?"พักขายตามหมวดหมู่":!station?.active?"ยังไม่มีจุดผลิตพร้อมใช้งาน":"เปิดขาย"));
      if(i.description)card.append(make("p",i.description));
      const photo=window.WanaMenuPhotos?.create(i.image_url,i.name,"wana-menu-image");
      if(photo)card.prepend(photo);
      else if(safePhoto(i.image_url)){const image=make("img");image.className="wana-menu-image";image.alt=i.name;image.loading="lazy";image.src=i.image_url;image.onerror=()=>{image.hidden=true;};card.prepend(image);}
      else if(i.image_url)card.append(make("small","มีรูปเดิมจากแหล่งอื่น"));
      if(canWrite()){
        const edit=make("button","แก้ไข");edit.type="button";edit.disabled=busy||imageBusy;edit.addEventListener("click",()=>startEdit(i));
        const toggle=make("button",i.active?"ปิดขายชั่วคราว":"เปิดขายอีกครั้ง");toggle.type="button";toggle.disabled=busy||imageBusy;toggle.addEventListener("click",()=>void changeItem(i,{active:!i.active}));
        const archive=make("button","เลิกขายถาวร");archive.type="button";archive.className="wana-danger";archive.disabled=busy||imageBusy;
        archive.addEventListener("click",()=>{if(!canWrite()||busy||imageBusy)return;if(confirm("ยืนยันนำเมนู "+i.name+" ออกจากรายการขายถาวร? เมนูจะไม่แสดงในหน้าขายและหน้าตั้งค่าอีก แต่ประวัติออเดอร์เดิมจะยังอยู่"))void changeItem(i,{active:false,archived_at:new Date().toISOString()});});
        card.append(edit,toggle,archive);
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
        api("menu_categories",{...scope,select:"id,name,parent_id,station_id,sort_order,active",order:"sort_order.asc,name.asc"}),
        api("menu_items",{...scope,archived_at:"is.null",select:"id,category_id,station_id,name,price,description,image_url,active",order:"name.asc"}),
        api("kitchen_stations",{...scope,select:"id,name,active",order:"name.asc"}),
        api("menu_option_groups",{...scope,select:"id,menu_item_id,name,min_choices,max_choices",order:"created_at.asc"}),
        api("menu_options",{...scope,select:"id,group_id,name,price_delta,active",order:"created_at.asc"})
      ]);
      if(v!==version||!getToken()||selected!==store)return;
      cats=c;items=i;stations=s;groups=g;choices=o;
      filterOptions();resetCategoryEditor();resetEditor();optionUI?.refresh();status("เชื่อมข้อมูล Supabase แล้ว");
    }catch{if(v===version){cats=[];items=[];stations=[];groups=[];choices=[];optionUI?.clear();filterOptions("","");resetCategoryEditor();resetEditor();status("โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและสิทธิ์");}}
    finally{if(v===version){busy=false;sync();render();}}
  }
  function startEdit(i){
    if(busy||imageBusy||!canWrite())return;
    showMenuTab("products");editId=i.id;$("menuEditorTitle").textContent="แก้ไขเมนู";
    itemCategories(i.category_id);stationOptions($("menuItemStation"),i.station_id);
    $("menuName").value=i.name;$("menuPrice").value=i.price;
    $("menuDescription").value=i.description||"";resetPhoto(i.image_url||null);$("menuActive").checked=i.active;
    $("menuCancel").hidden=false;$("menuName").focus();sync();
  }
  function startEditCategory(c){
    if(busy||imageBusy||!canWrite())return;
    showMenuTab("categories");categoryEditId=c.id;categoryEditorOptions();
    $("menuCategoryTitle").textContent="แก้ไข"+(c.parent_id?"หมวดย่อย":"หมวดหลัก");
    $("menuCategoryName").value=c.name;$("menuCategorySort").value=String(c.sort_order??0);$("menuCategoryActive").checked=c.active;
    $("menuCategorySave").textContent="บันทึกหมวดหมู่";$("menuCategoryCancel").hidden=false;
    sync();$("menuCategoryName").focus();
  }
  async function write(table,id,body,photo=null){
    if(busy||imageBusy||!canWrite()||!getToken())return;
    const v=version, store=selected;
    busy=true;sync();render();status("กำลังบันทึก...");
    try{
      if(photo){
        if(!pendingUploadUrl){status("กำลังอัปโหลดรูป...");const url=await uploadMenuPhoto(store,photo,getToken());if(v!==version||!getToken()||selected!==store)return;pendingUploadUrl=url;}
        body={...body,image_url:pendingUploadUrl};
        status("กำลังบันทึกเมนู...");
      }
      const result=id?await api(table,{id:"eq."+id,store_id:"eq."+store},"PATCH",body):await api(table,{},"POST",{...body,store_id:store});
      if(v!==version||!getToken()||selected!==store)return;
      if(!Array.isArray(result)||result.length!==1)throw new Error("Not saved");
      window.dispatchEvent(new Event("wana:menu-changed"));
      $("menuStationForm").reset();
      await load();
      if(selected===store&&getToken()&&version===v+1&&$("menuStatus").textContent==="เชื่อมข้อมูล Supabase แล้ว")status("บันทึกข้อมูลจริงแล้ว");
    }catch{if(v===version)status("ยังยืนยันการบันทึกไม่ได้ กรุณาโหลดข้อมูลอีกครั้งก่อนลองใหม่");}
    finally{if(v===version){busy=false;sync();render();}}
  }
  function changeItem(i,body){if(!canWrite()||busy||imageBusy)return;return write("menu_items",i.id,body);}
  $("menuStoreForm").addEventListener("submit",async event=>{
    event.preventDefault();if(busy||imageBusy||!canCreateStore()||!getToken())return;
    const name=$("menuNewStoreName").value.trim();
    if(!name||name.length>100){$("menuStoreCreateStatus").textContent="กรุณากรอกชื่อร้านค้าไม่เกิน 100 ตัวอักษร";return;}
    if(!pendingStore)pendingStore={id:crypto.randomUUID(),name};
    if(name!==pendingStore.name){$("menuStoreCreateStatus").textContent="กรุณาตรวจสอบการบันทึกร้านเดิมให้เสร็จก่อน";return;}
    const v=version,attempt=pendingStore;busy=true;sync();$("menuStoreCreateStatus").textContent="กำลังบันทึกร้านค้า...";
    try{
      const saved=await request("/rest/v1/rpc/wana_create_store",{method:"POST",token:getToken(),body:{p_name:attempt.name,p_client_id:attempt.id},signal:AbortSignal.timeout(20000)});
      if(v!==version||!getToken())return;
      if(saved?.id!==attempt.id||typeof saved.name!=="string")throw Error("Invalid store response");
      pendingStore=null;$("menuStoreForm").reset();
      if(!stores.some(s=>s.id===saved.id))stores.push({id:saved.id,name:saved.name,read:true,write:true,storeCreate:true});
      options($("menuStore"),stores);$("menuStore").value=selected;render();
      $("menuStoreCreateStatus").textContent="บันทึกร้านค้าแล้ว · "+saved.name+" · เลือกร้านใหม่ด้านบนเพื่อตั้งค่า";
      window.dispatchEvent(new CustomEvent("wana:stores-changed",{detail:{storeId:saved.id,name:saved.name}}));
    }catch(e){
      if(v!==version)return;
      if(e?.status>=400&&e.status<500&&![408,429].includes(e.status))pendingStore=null;
      $("menuStoreCreateStatus").textContent=e?.status===403||e?.code==="42501"?"บัญชีนี้ไม่มีสิทธิ์เพิ่มร้านค้า":pendingStore?"ยังยืนยันผลไม่ได้ กดตรวจสอบบันทึกร้านเดิมอีกครั้งเพื่อป้องกันการสร้างซ้ำ":"เพิ่มร้านค้าไม่สำเร็จ กรุณาตรวจชื่อร้านและสิทธิ์";
    }finally{if(v===version){busy=false;sync();}}
  });
  $("menuItemForm").addEventListener("submit",event=>{
    event.preventDefault();if(busy||imageBusy||!canWrite())return;
    updateItemCategory();
    const name=$("menuName").value.trim(), raw=$("menuPrice").value, price=Number(raw),category_id=$("menuCategory").value;
    const image=savedImage,station_id=$("menuItemStation").value||null,old=originalItem(),c=category(category_id);
    if(!name||raw===""||!/^\d+(\.\d{1,2})?$/.test(raw)||!Number.isFinite(price)||price<0||price>999999.99||!c||!categoryAvailable(c)&&old?.category_id!==category_id){status("กรุณาตรวจชื่อ ราคา และเลือกหมวดหมู่ที่เปิดใช้งาน");return;}
    if(station_id&&!stations.some(s=>s.id===station_id&&(s.active||old?.station_id===station_id))){status("กรุณาเลือกจุดผลิตที่เปิดใช้งาน");return;}
    void write("menu_items",editId,{name,price,category_id,station_id,description:$("menuDescription").value.trim()||null,image_url:image||null,active:$("menuActive").checked},pendingImage);
  });
  $("menuCategoryForm").addEventListener("submit",event=>{
    event.preventDefault();if(busy||imageBusy||!canWrite())return;
    const name=$("menuCategoryName").value.trim(),station_id=$("menuStation").value||null,parent_id=$("menuCategoryParent").value||null;
    const old=originalCategory(),parent=category(parent_id),rawSort=$("menuCategorySort").value,sort_order=Number(rawSort);
    if(!name||name.length>100||cats.some(c=>c.id!==categoryEditId&&(c.parent_id||null)===parent_id&&c.name.trim().toLocaleLowerCase("th")===name.toLocaleLowerCase("th"))){status("กรุณาใช้ชื่อหมวดหมู่ที่ไม่ซ้ำภายในหมวดหลักเดียวกัน");return;}
    if(!/^\d+$/.test(rawSort)||!Number.isInteger(sort_order)||sort_order<0||sort_order>2147483647){status("ลำดับแสดงต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 2147483647");return;}
    if(parent_id&&(!parent||parent.parent_id||parent_id===categoryEditId||!parent.active&&old?.parent_id!==parent_id)){status("กรุณาเลือกหมวดหลักที่เปิดใช้งาน และไม่เลือกหมวดตัวเอง");return;}
    if(parent_id&&children(categoryEditId).length){status("หมวดนี้มีหมวดย่อย จึงย้ายไปเป็นหมวดย่อยไม่ได้");return;}
    if(station_id&&!stations.some(s=>s.id===station_id&&(s.active||old?.station_id===station_id))){status("กรุณาเลือกจุดผลิตที่เปิดใช้งาน");return;}
    void write("menu_categories",categoryEditId,{name,parent_id,station_id,sort_order,active:$("menuCategoryActive").checked});
  });
  $("menuStationForm").addEventListener("submit",event=>{
    event.preventDefault();if(busy||imageBusy||!canWrite())return;const name=$("menuStationName").value.trim();
    if(!name||stations.some(s=>s.name.toLocaleLowerCase("th")===name.toLocaleLowerCase("th"))){status("กรุณาใช้ชื่อจุดผลิตที่ไม่ซ้ำ");return;}
    void write("kitchen_stations",null,{name});
  });
  $("menuCancel").addEventListener("click",()=>{if(busy||imageBusy)return;resetEditor();sync();});
  $("menuCategoryCancel").addEventListener("click",()=>{if(busy||imageBusy)return;resetCategoryEditor();sync();});
  $("menuCategoryParent").addEventListener("change",categoryHint);
  $("menuMainCategory").addEventListener("change",()=>{itemSubcategories();sync();});
  $("menuSubcategory").addEventListener("change",updateItemCategory);
  $("menuReload").addEventListener("click",()=>{if(!busy&&!imageBusy)void load();});
  $("menuFilter").addEventListener("change",()=>{filterOptions($("menuFilter").value,"");render();});
  $("menuSubFilter").addEventListener("change",render);
  $("menuSearch").addEventListener("input",render);
  $("menuStore").addEventListener("change",()=>{if(busy||imageBusy)return;selected=$("menuStore").value;cats=[];items=[];stations=[];groups=[];choices=[];optionUI?.clear();filterOptions("","");resetCategoryEditor();resetEditor();void load();});
  const optionUI=typeof window.createWanaOptions==="function"?window.createWanaOptions({getData:()=>({items,groups,choices,busy,canWrite:canWrite()}),write,status}):null;
  const modifiers=$("modItem")?.closest("section");if(modifiers)$("menuProductsPanel").append(modifiers);
  return {
    open(allowed){version++;stores=allowed.filter(s=>s.read);options($("menuStore"),stores);selected=stores[0]?.id||"";root.hidden=!selected;if(selected)void load();},
    refreshStores(allowed){
      const next=allowed.filter(s=>s.read);
      if(!next.some(s=>s.id===selected)){this.clear();this.open(allowed);return;}
      stores=next;options($("menuStore"),stores);$("menuStore").value=selected;sync();render();
    },
    clear(){version++;busy=false;stores=[];pendingStore=null;$("menuStoreForm").reset();$("menuStoreCreateStatus").textContent="";$("menuStoreList").replaceChildren();$("menuStationList").replaceChildren();for(const b of menuTabs)b.disabled=false;showMenuTab("products");cats=[];items=[];stations=[];groups=[];choices=[];optionUI?.clear();selected="";root.hidden=true;$("menuSearch").value="";options($("menuStore"),[]);filterOptions("","");$("menuStationForm").reset();resetCategoryEditor();resetEditor();$("menuCategoryTree").replaceChildren();$("menuList").replaceChildren();$("menuCount").textContent="";status("");}
  };
};
