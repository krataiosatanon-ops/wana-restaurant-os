"use strict";
(()=>{
 const $=id=>document.getElementById(id),dash=$("dashboard"),nav=$("wanaNav");
 if(!dash||!nav)return;
 const buttons=[...nav.querySelectorAll("[data-view]")];
 const views={home:null,sale:"orderPanel",tables:"orderPanel",kitchen:"kitchenPanel",cashier:"paymentPanel",menu:"menuPanel",staff:"directory",paymentSettings:"paymentPanel"};
 let current="home";
 function available(view){
  if(view==="home")return true;
  const panel=$(views[view]);if(!panel||panel.hidden)return false;
  if(view==="sale")return !$("posComposer")?.hidden;
  if(view==="paymentSettings")return !!$("ppForm")&&!$("ppForm").hidden;
  return true;
 }
 function show(view,scroll=true){
  if(!available(view))return;
  current=view;dash.dataset.view=view;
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
 const op=$("orderPanel"),composer=$("posComposer"),pay=$("paymentPanel");
 if(op&&composer){
  const tableHeading=$("posTables")?.previousElementSibling;
  const billHeading=$("posOpenOrders")?.previousElementSibling;
  for(const n of [$("posTableForm"),tableHeading,$("posTables"),billHeading,$("posOpenOrders")])if(n)n.dataset.area="tables";
  composer.dataset.area="sale";
  const picker=$("posMenu")?.parentElement,editor=$("posItemEditor"),cart=$("posCart")?.parentElement;
  const sel=$("posCategory"),categoryLabel=composer.querySelector('label[for="posCategory"]');
  if(picker&&editor&&cart&&sel&&categoryLabel){
   const old=picker.parentElement,layout=document.createElement("div");layout.className="wana-pos-grid";
   const rail=document.createElement("div");rail.className="menu-card wana-category";const title=document.createElement("h3");title.textContent="หมวดอาหาร";
   rail.append(title,categoryLabel,sel);
   const list=document.createElement("div");list.className="wana-category-list";rail.append(list);
   const middle=document.createElement("div");middle.className="wana-pos-middle";middle.append(picker,editor);
   cart.classList.add("wana-cart");layout.append(rail,middle,cart);old.replaceWith(layout);
   function categoryButtons(){list.replaceChildren();for(const o of sel.options){const b=document.createElement("button");b.type="button";b.textContent=o.textContent;b.disabled=sel.disabled;b.classList.toggle("active",o.value===sel.value);b.setAttribute("aria-pressed",String(o.value===sel.value));b.onclick=()=>{sel.value=o.value;sel.dispatchEvent(new Event("change",{bubbles:true}));};list.append(b);}}
   new MutationObserver(categoryButtons).observe(sel,{childList:true,attributes:true,attributeFilter:["disabled"],subtree:false});sel.addEventListener("change",categoryButtons);categoryButtons();
  }
  $("posTables")?.addEventListener("click",e=>{if(e.target.closest("button")?.textContent.trim()==="รับออเดอร์")show("sale");});
 }
 if(pay){const config=$("ppForm")?.closest("section");if(config)config.dataset.area="paymentSettings";for(const n of [$("payBills"),$("payEditor")])if(n)n.dataset.area="cashier";}
 const observer=new MutationObserver(sync);
 for(const node of [dash,...Object.values(views).filter(Boolean).map($),$("posComposer"),$("ppForm")].filter(Boolean))observer.observe(node,{attributes:true,attributeFilter:["hidden"]});
 sync();
})();