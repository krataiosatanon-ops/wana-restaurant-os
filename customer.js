"use strict";
(()=>{
 const menu=window.WANA_CUSTOMER_MENU, schedule=window.WanaCustomerSchedule;
 const $=id=>document.getElementById(id), el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const baht=n=>"฿"+Number(n).toLocaleString("th-TH",{maximumFractionDigits:2});
 const orderLabels={dine_in:"ทานที่ร้าน",takeaway:"รับกลับบ้าน",delivery:"จัดส่งถึงบ้าน"};
 const categories=menu.categories.slice().sort((a,b)=>a.sort_order-b.sort_order||a.name.localeCompare(b.name,"th"));
 const byCategory=new Map(categories.map(c=>[c.id,c]));
 const byId=new Map(menu.items.map(x=>[x.id,x]));
 const cart=new Map();
 let root="",sub="",channel="dine_in";
 const photo=(item,cls)=>window.WanaMenuPhotos?.create(item?.image_url,item?.name,cls);
 const hero=menu.items.find(x=>x.name.includes("Honey Hawaiian")&&x.image_url)||menu.items.find(x=>x.image_url);
 const heroFallback=el("div","photo-placeholder","WANA SOURDOUGH PIZZA");
 $("heroPhoto").append(heroFallback);
 const hp=photo(hero,"hero-image");if(hp)$("heroPhoto").append(hp);
 function addTab(parent,label,value,chosen,click){
  const btn=el("button",chosen===value?"active":"",label);btn.type="button";btn.setAttribute("aria-pressed",String(chosen===value));btn.onclick=click;parent.append(btn);
 }
 function categoriesRender(){
  const roots=categories.filter(c=>!c.parent_id);
  $("mainCats").replaceChildren();addTab($("mainCats"),"ทั้งหมด","",root,()=>{root="";sub="";categoriesRender();productsRender();});
  for(const c of roots)addTab($("mainCats"),c.name,c.id,root,()=>{root=c.id;sub="";categoriesRender();productsRender();});
  const children=categories.filter(c=>c.parent_id===root&&root);
  $("subCats").hidden=!children.length;$("subCats").replaceChildren();
  if(children.length){addTab($("subCats"),"ทั้งหมด","",sub,()=>{sub="";categoriesRender();productsRender();});for(const c of children)addTab($("subCats"),c.name,c.id,sub,()=>{sub=c.id;categoriesRender();productsRender();});}
 }
 function productsRender(){
  const query=$("search").value.trim().toLocaleLowerCase("th");
  const filtered=menu.items.filter(x=>(!root||x.category_id===root||byCategory.get(x.category_id)?.parent_id===root)&&(!sub||sub===x.category_id)&&(!query||x.name.toLocaleLowerCase("th").includes(query)));
  $("menuCount").textContent=filtered.length+" รายการ";
  $("products").replaceChildren();
  if(!filtered.length){$("products").append(el("div","empty","ไม่พบเมนูที่ค้นหา"));return;}
  for(const item of filtered){
   const canOrder=item.available&&Number(item.price)>0;
   const card=el("article","product"+(canOrder?"":" unavailable")), wrap=el("div","product-image-wrap");
   wrap.append(el("div","photo-placeholder","ยังไม่มีรูปเมนู"));
   const p=photo(item,"product-image");if(p)wrap.append(p);
   if(!canOrder)wrap.append(el("span","unavailable-label",!item.available?"ไม่พร้อมขาย":"ยังไม่กำหนดราคา"));
   const info=el("div","product-info"), bottom=el("div","product-bottom"), btn=el("button","add","+");
   btn.type="button";btn.disabled=!canOrder;btn.setAttribute("aria-label","เพิ่ม "+item.name+" ลงตะกร้า");btn.onclick=()=>change(item.id,1);
   bottom.append(el("span","price",item.price>0?baht(item.price):"—"),btn);info.append(el("h3","",item.name),bottom);card.append(wrap,info);$("products").append(card);
  }
 }
 function change(id,d){
  const item=byId.get(id);if(!item?.available||!(item.price>0))return;
  const qty=Math.min(99,Math.max(0,(cart.get(id)||0)+d));if(qty)cart.set(id,qty);else cart.delete(id);renderCart();
 }
 function total(){return [...cart.entries()].reduce((t,[id,q])=>t+byId.get(id).price*q,0);}
 function quantity(){return [...cart.values()].reduce((s,q)=>s+q,0);}
 function lines(target,controls){
  target.replaceChildren();if(!cart.size){target.append(el("p","cart-empty","ยังไม่มีอาหารในตะกร้า"));return;}
  for(const [id,q] of cart){
   const item=byId.get(id),row=el("div","cart-line"),main=el("div");
   main.append(el("strong","",item.name));
   if(controls){
    const qty=el("div","qty-controls"),minus=el("button","","−"),plus=el("button","","+");
    minus.type=plus.type="button";minus.setAttribute("aria-label","ลด "+item.name);plus.setAttribute("aria-label","เพิ่ม "+item.name);minus.onclick=()=>change(id,-1);plus.onclick=()=>change(id,1);plus.disabled=q>=99;qty.append(minus,el("span","",q),plus);main.append(qty);
   }else main.append(el("div","small-note",q+" × "+baht(item.price)));
   row.append(main,el("span","line-price",baht(item.price*q)));target.append(row);
  }
 }
 function deliveryState(){
  const s=schedule.status();$("deliveryAvailability").textContent=s.text+" (ทดลอง)";
  $("deliveryReviewState").textContent=s.open?s.text:s.text+" — เลือกช่องทางอื่น หรือปรับช่วงเวลาที่หน้าตั้งค่าตัวอย่าง";
  $("previewConfirm").disabled=channel==="delivery"&&!s.open;return s;
 }
 function renderCart(){
  lines($("cartList"),true);const count=quantity();$("cartCount").textContent=count;$("cartTotal").textContent=baht(total());$("mobileCount").textContent="ตะกร้า "+count+" รายการ";$("mobileTotal").textContent=baht(total());$("mobileCart").hidden=!count;$("reviewButton").disabled=!count;
  if($("reviewDialog").open){lines($("reviewItems"),false);$("reviewTotal").textContent=baht(total());}
 }
 function setChannel(value){
  channel=value;
  document.querySelectorAll("[data-channel]").forEach(btn=>{const active=btn.dataset.channel===channel;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));});
  deliveryState();
 }
 for(const button of document.querySelectorAll("[data-channel]"))button.onclick=()=>setChannel(button.dataset.channel);
 for(const table of menu.tables){const opt=el("option","","โต๊ะ "+table);opt.value=table;$("table").append(opt);}
 function review(){
  if(!quantity())return;
  $("reviewChannel").textContent=orderLabels[channel];
  $("tableFields").hidden=channel!=="dine_in";$("pickupFields").hidden=channel!=="takeaway";$("deliveryFields").hidden=channel!=="delivery";
  $("reviewMessage").textContent="";lines($("reviewItems"),false);$("reviewTotal").textContent=baht(total());deliveryState();$("reviewDialog").showModal();
 }
 $("reviewButton").onclick=$("mobileReview").onclick=review;
 $("reviewClose").onclick=()=>$("reviewDialog").close();
 $("reviewDialog").addEventListener("close",()=>{for(const id of ["table","pickup","customer","phone","address","note"])$(id).value="";$("reviewMessage").textContent="";});
 $("previewConfirm").onclick=()=>{
  if(channel==="delivery"&&!deliveryState().open){$("reviewMessage").textContent="ขณะนี้นอกเวลารับจัดส่ง";return;}
  if(channel==="dine_in"&&!$("table").value){$("reviewMessage").textContent="กรุณาเลือกโต๊ะ";$("table").focus();return;}
  if(channel==="delivery"&&["customer","phone","address"].some(id=>!$(id).value.trim())){$("reviewMessage").textContent="กรุณากรอกข้อมูลสมมติให้ครบ";return;}
  $("reviewMessage").textContent="จำลองออเดอร์สำเร็จ ✓ ไม่มีการส่งคำสั่งซื้อจริง";
  $("previewConfirm").disabled=true;
 };
 $("search").addEventListener("input",productsRender);window.addEventListener("storage",deliveryState);document.addEventListener("visibilitychange",deliveryState);
 setInterval(()=>{if(!$("reviewMessage").textContent.includes("สำเร็จ"))deliveryState();},30000);
 categoriesRender();productsRender();renderCart();deliveryState();
})();