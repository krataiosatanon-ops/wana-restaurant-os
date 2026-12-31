"use strict";
(()=>{
 const canvas=document.getElementById("testQR"), qr=window.qrcode(0,"M");qr.addData("WANA PRINT CONNECT TEST","Byte");qr.make();
 const count=qr.getModuleCount(),scale=8;canvas.width=canvas.height=(count+8)*scale;
 const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#000";
 for(let r=0;r<count;r++)for(let c=0;c<count;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*scale,(r+4)*scale,scale,scale);
 window.WanaPrintConnect.mount({area:document.getElementById("wanaPrintArea"),canPrint:()=>true,testMode:true});
})();