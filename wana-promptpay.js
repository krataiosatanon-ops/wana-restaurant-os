"use strict";
window.WanaPromptPay=(()=>{
 const tlv=(tag,value)=>{value=String(value);if(value.length>99)throw Error("Invalid field length");return tag+String(value.length).padStart(2,"0")+value;};
 function crc16(input){let crc=0xffff;for(const ch of input){crc^=ch.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;}return crc.toString(16).toUpperCase().padStart(4,"0");}
 function payload(type,id,amountCents){
  if(!Number.isSafeInteger(amountCents)||amountCents<1||amountCents>9999999999)throw Error("Invalid amount");
  let target;
  if(type==="mobile"&&/^0[0-9]{9}$/.test(id))target=tlv("01","0066"+id.slice(1));
  else if(type==="tax_id"&&/^[0-9]{13}$/.test(id))target=tlv("02",id);
  else throw Error("Invalid recipient");
  const text=tlv("00","01")+tlv("01","12")+tlv("29",tlv("00","A000000677010111")+target)+tlv("53","764")+tlv("54",(amountCents/100).toFixed(2))+tlv("58","TH")+"6304";
  return text+crc16(text);
 }
 function render(canvas,text){const qr=window.qrcode(0,"M");qr.addData(text,"Byte");qr.make();const count=qr.getModuleCount(),scale=Math.max(4,Math.floor(320/(count+8)));canvas.width=canvas.height=(count+8)*scale;const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#000";for(let r=0;r<count;r++)for(let c=0;c<count;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*scale,(r+4)*scale,scale,scale);}
 return {payload,render,crc16};
})();