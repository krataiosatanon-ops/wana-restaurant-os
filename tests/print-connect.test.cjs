const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{JSDOM}=require("jsdom");
const root=path.resolve(__dirname,"..");
const dom=new JSDOM(fs.readFileSync(path.join(root,"print-connect.html"),"utf8"),{url:"https://example.com/",runScripts:"outside-only"});
const w=dom.window;let drawQr=0;
w.HTMLCanvasElement.prototype.getContext=function(){
 const canvas=this;
 return {font:"",measureText(s){return {width:s.length*12};},fillRect(){},fillText(){},save(){},restore(){},translate(){},drawImage(){drawQr++;},getImageData(){const data=new Uint8ClampedArray(canvas.width*canvas.height*4);data.fill(255);data.set([0,0,0,255],0);return {data};}};
};
w.eval(fs.readFileSync(path.join(root,"wana-print-connect.js"),"utf8"));
const P=w.WanaPrintConnect;
assert(P.validIp("192.168.1.222"));assert(P.validIp("172.16.2.4"));assert(!P.validIp("8.8.8.8"));assert(!P.validIp("192.168.001.1"));assert(!P.validIp("localhost"));
const area=w.document.getElementById("wanaPrintArea"),sheet=area.querySelector(".wana-print-sheet");
const p=P.drawSheet(sheet,576);assert.equal(p.width,576);assert(p.height>200);const data=Buffer.from(p.raster,"base64");assert.equal(data.length,72*p.height);assert.equal(data[0],0x80);assert.equal(data[1],0);assert(drawQr>0);
let allowed=true;const mount=P.mount({area,canPrint:()=>allowed});
const ip=w.document.getElementById("wanaDirectIp"),save=w.document.getElementById("wanaDirectSave"),share=w.document.getElementById("wanaDirectShare");
assert(share.disabled);ip.value="8.8.8.8";save.click();assert(share.disabled);ip.value="192.168.1.222";save.click();assert(!share.disabled);
allowed=false;mount.refresh();assert(share.disabled);assert(w.document.getElementById("wanaDirectPanel").hidden);
console.log("PASS: IP restrictions, raster packing, QR canvas presence and permissions.");
dom.window.close();
