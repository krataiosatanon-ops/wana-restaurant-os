"use strict";
(()=>{
 const $=id=>document.getElementById(id),dash=$("dashboard"),nav=$("wanaNav");
 if(!dash||!nav)return;
 const buttons=[...nav.querySelectorAll("[data-view]")];
 const views={home:null,sale:"orderPanel",tables:"orderPanel",customerOrders:"customerOrderPanel",cashier:"paymentPanel",reports:"reportPanel",shift:"reportPanel",menu:"menuPanel",staff:"directory",paymentSettings:"paymentPanel"};
 let current="home";
 const toggle=document.createElement("button");toggle.type="button";toggle.id="wanaNavToggle";toggle.setAttribute("aria-controls","wanaNav");
 const top=$("wanaTop");top.prepend(toggle);
 let collapsed=window.matchMedia("(max-width:1100px)").matches;
 try{const saved=localStorage.getItem("wana.nav.collapsed");if(saved!==null)collapsed=saved==="1";}catch{}
 function navLayout(){
  dash.dataset.navCollapsed=String(collapsed);
  toggle.textContent=collapsed?"☰ เมนู":"☰";
  toggle.setAttribute("aria-label",collapsed?"เปิดเมนูระบบ":"พับเมนูระบบ");
  toggle.setAttribute("aria-expanded",String(!collapsed));
 }
 toggle.addEventListener("click",()=>{collapsed=!collapsed;navLayout();try{localStorage.setItem("wana.nav.collapsed",collapsed?"1":"0");}catch{}});
 navLayout();
 function available(view){
  if(view==="home")return true;
  const panel=$(views[view]);if(!panel||panel.hidden)return false;
  if(view==="sale")return !$("posComposer")?.hidden;
  if(view==="paymentSettings")return !!$("ppForm")&&!$("ppForm").hidden;
  return true;
 }
 function show(view,scroll=true){
  if(!available(view))return;
  const changed=current!==view;current=view;dash.dataset.view=view;
  if(changed&&view==="tables")window.dispatchEvent(new Event("wana:tables-open"));if(changed&&view==="customerOrders")window.dispatchEvent(new Event("wana:customer-orders-open"));if(changed&&(view==="reports"||view==="shift"))window.dispatchEvent(new Event("wana:reports-open"));
  for(const b of buttons){const active=b.dataset.view===view;b.classList.toggle("active",active);if(active)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
  $("wanaScreenTitle").textContent=buttons.find(b=>b.dataset.view===view)?.textContent.trim()||"ภาพรวม";
  if(scroll)window.scrollTo(0,0);
 }
 function sync(){
  for(const b of buttons)b.hidden=!available(b.dataset.view);
  if(dash.hidden){current="home";dash.dataset.view="home";return;}
  if(!available(current))show("home",false);else show(current,false);
 }
 for(const b of buttons)b.addEventListener("click",()=>show(b.dataset.view));
 $("qrHomeShortcut")?.addEventListener("click",()=>show("customerOrders"));
 const op=$("orderPanel"),composer=$("posComposer"),pay=$("paymentPanel");
 if(op&&composer){
  const tableHeading=$("posTables")?.previousElementSibling;
  const billHeading=$("posOpenOrders")?.previousElementSibling;
  for(const n of [$("posTableTabs"),$("posTableMonitor"),$("posTableManage"),$("posTableForm"),tableHeading,$("posTables"),billHeading,$("posOpenOrders")])if(n)n.dataset.area="tables";
  composer.dataset.area="sale";
  const picker=$("posMenu")?.parentElement,editor=$("posItemEditor"),cart=$("posCart")?.parentElement;
  const sel=$("posCategory"),categoryLabel=composer.querySelector('label[for="posCategory"]');
  if(picker&&editor&&cart&&sel&&categoryLabel){
   const old=picker.parentElement,layout=document.createElement("div");layout.className="wana-pos-grid";
   const rail=document.createElement("div");rail.className="menu-card wana-category";const title=document.createElement("h3");title.textContent="หมวดหลัก";
   rail.append(title,categoryLabel,sel);
   const list=document.createElement("div");list.className="wana-category-list";rail.append(list);
   const subGroup=$("posSubcategoryFilter"),subSel=$("posSubcategory");
   const subList=document.createElement("div");subList.className="wana-category-list wana-subcategory-list";
   if(subGroup&&subSel){const subTitle=document.createElement("h3");subTitle.textContent="หมวดย่อย";subGroup.prepend(subTitle);subGroup.append(subList);rail.append(subGroup);}
   const middle=document.createElement("div");middle.className="wana-pos-middle";middle.append(picker);
   cart.classList.add("wana-cart");cart.insertBefore(editor,$("posCart"));
   layout.append(rail,middle,cart);old.replaceWith(layout);
   function connectCategoryButtons(select,target){
    function render(){target.replaceChildren();for(const o of select.options){const b=document.createElement("button");b.type="button";b.textContent=o.textContent;b.disabled=select.disabled;b.classList.toggle("active",o.value===select.value);b.setAttribute("aria-pressed",String(o.value===select.value));b.onclick=()=>{select.value=o.value;select.dispatchEvent(new Event("change",{bubbles:true}));};target.append(b);}}
    new MutationObserver(render).observe(select,{childList:true,attributes:true,attributeFilter:["disabled"],subtree:false});select.addEventListener("change",render);render();
   }
   connectCategoryButtons(sel,list);if(subSel)connectCategoryButtons(subSel,subList);
  }
  window.addEventListener("wana:pos-sale",()=>show("sale"));
 }
 if(pay){const config=$("ppForm")?.closest("section");if(config)config.dataset.area="paymentSettings";for(const n of [$("payCashierArea"),$("payBills"),$("payEditor")])if(n)n.dataset.area="cashier";}
 const observer=new MutationObserver(sync);
 for(const node of [dash,...Object.values(views).filter(Boolean).map($),$("posComposer"),$("ppForm")].filter(Boolean))observer.observe(node,{attributes:true,attributeFilter:["hidden"]});
 sync();
})();
