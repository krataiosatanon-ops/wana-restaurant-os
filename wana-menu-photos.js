"use strict";
// Only store-uploaded photos and explicitly listed generated menu images are trusted.
window.WanaMenuPhotos=(()=>{
 const uploadedPrefix="https://mmichtgmmtcntvashekb.supabase.co/storage/v1/object/public/wana-menu-images/";
 const uuid="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
 const uploadedPath=new RegExp("^"+uuid+"/"+uuid+"\\.jpg$");
 const generatedUrl=/^https:\/\/krataiosatanon-ops\.github\.io\/wana-restaurant-os\/assets\/menu\/(generated-20261227-0[1-6]\.(?:png|jpg))#tile=([0-2])-([0-2])$/;
 const drinkUrl=/^https:\/\/krataiosatanon-ops\.github\.io\/wana-restaurant-os\/assets\/menu\/(wana-drink-20261231-(?:0[1-9]|[1-3][0-9]|4[0-6])\.webp)$/;
 const singleGeneratedUrl=/^https:\/\/krataiosatanon-ops\.github\.io\/wana-restaurant-os\/assets\/menu\/(wana-20261228-(?:steak|tuna-salad|pandan-toast|nutella-toast|thong-muan|pad-thai|pork-steak|salmon-rice|pork-belly|salmon-yum|ovaltine)\.png)$/;
 function parse(url){
  if(typeof url!=="string"||/[\u0000-\u0020\u007f]/.test(url))return null;
  if(url.startsWith(uploadedPrefix)&&uploadedPath.test(url.slice(uploadedPrefix.length)))return {kind:"uploaded",src:url};
  const single=singleGeneratedUrl.exec(url)||drinkUrl.exec(url);
  if(single)return {kind:"generated",src:"./assets/menu/"+single[1],single:true};
  const match=generatedUrl.exec(url);
  return match?{kind:"generated",src:"./assets/menu/"+match[1],row:Number(match[2]),column:Number(match[3])}:null;
 }
 function create(url,name,className){
  const photo=parse(url);if(!photo)return null;
  const label=String(name||"ภาพเมนู");
  if(photo.kind==="uploaded"){
   const img=document.createElement("img");img.className=className;img.alt=label;img.loading="lazy";img.decoding="async";img.src=photo.src;
   img.onerror=()=>{img.hidden=true;};return img;
  }
  const tile=document.createElement("span");tile.className=className+" wana-generated-photo";
  tile.setAttribute("role","img");tile.setAttribute("aria-label",label+" — ภาพประกอบ");
  const img=document.createElement("img");img.className=photo.single?"wana-photo-single":"wana-photo-atlas";img.alt="";img.setAttribute("aria-hidden","true");
  img.setAttribute("loading","lazy");img.setAttribute("decoding","async");
  if(!photo.single){img.style.left=(-photo.column*100)+"%";img.style.top=(-photo.row*100)+"%";}
  img.onerror=()=>{tile.hidden=true;};img.src=photo.src;
  const caption=document.createElement("small");caption.className="wana-photo-label";caption.textContent="ภาพประกอบ";caption.setAttribute("aria-hidden","true");tile.append(img,caption);
  return tile;
 }
 return Object.freeze({parse,create});
})();
