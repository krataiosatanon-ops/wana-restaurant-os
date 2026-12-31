"use strict";
(()=>{
 const base="https://mmichtgmmtcntvashekb.supabase.co", key="sb_publishable_lJEAv0vZVof6HYZF27xRww_G-a-OVH3";
 const $=id=>document.getElementById(id), msg=s=>{$("status").textContent=s;};
 let token=null,busy=false,expires=0;
 const fragment=new URLSearchParams(location.hash.slice(1)), query=new URLSearchParams(location.search);
 const callback=fragment.has("access_token")||fragment.has("error")||fragment.has("error_code")||query.has("error")||query.has("error_code")||query.has("code");
 // Scrub auth parameters before any network request; never store tokens.
 if(location.hash||location.search)history.replaceState(null,"",location.pathname);
 async function api(path,{method="GET",body,auth}={}){
  const headers={apikey:key,Accept:"application/json"};
  if(auth)headers.Authorization="Bearer "+auth;
  if(body!==undefined)headers["Content-Type"]="application/json";
  const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});
  if(!r.ok){let code="";try{const problem=await r.json();code=problem.error_code||problem.code||"";}catch{}throw Object.assign(new Error("Request failed"),{status:r.status,code});}
  if(r.status===204)return null;
  return r.json();
 }
 function requestMode(s){token=null;expires=0;$("resetForm").reset();$("resetForm").hidden=true;$("requestForm").hidden=false;msg(s);}
 async function init(){
  if(!callback){requestMode("กรอกอีเมลเพื่อขอลิงก์กู้รหัสผ่าน");return;}
  const t=fragment.get("access_token");
  if(fragment.get("type")!=="recovery"||!t){requestMode("ลิงก์ไม่ถูกต้องหรือหมดอายุ กรุณาขอลิงก์ใหม่");return;}
  try{
   const user=await api("/auth/v1/user",{auth:t});
   if(!user?.id)throw Error("No user");
   const secs=Number(fragment.get("expires_in")||0);
   if(!Number.isFinite(secs)||secs<=0)throw Error("Expired");
   token=t;expires=Date.now()+Math.min(secs,900)*1000;
   $("requestForm").hidden=true;$("resetForm").hidden=false;msg("ตรวจสอบบัญชีแล้ว กรุณาตั้งรหัสผ่านใหม่");
  }catch{requestMode("ไม่สามารถยืนยันลิงก์ได้ กรุณาขอลิงก์ใหม่");}
 }
 $("requestForm").addEventListener("submit",async e=>{
  e.preventDefault();if(busy)return;busy=true;$("send").disabled=true;
  try{
   const redirect=new URL("./reset-password.html",location.href).href;
   await api("/auth/v1/recover?"+new URLSearchParams({redirect_to:redirect}),{method:"POST",body:{email:$("email").value.trim()}});
   msg("หากบัญชีนี้มีอยู่และระบบส่งอีเมลได้ กรุณาตรวจอีเมลและจดหมายขยะ");
  }catch{msg("ไม่สามารถส่งอีเมลได้ในขณะนี้ กรุณาลองใหม่ภายหลัง");}
  finally{busy=false;$("send").disabled=false;}
 });
 $("resetForm").addEventListener("submit",async e=>{
  e.preventDefault();if(busy)return;
  if(!token||Date.now()>=expires){requestMode("ลิงก์หมดอายุ กรุณาขอลิงก์ใหม่");return;}
  const password=$("newPassword").value;
  if(password.length<8||password!==$("confirmPassword").value){msg("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษรและทั้งสองช่องต้องตรงกัน");return;}
  busy=true;$("save").disabled=true;
  const activeToken=token;
  try{
   await api("/auth/v1/user",{method:"PUT",auth:activeToken,body:{password}});
   token=null;expires=0;$("resetForm").reset();$("resetForm").hidden=true;
   msg("ตั้งรหัสผ่านใหม่สำเร็จ กรุณากลับหน้าเข้าสู่ระบบ");
   try{await api("/auth/v1/logout?scope=global",{method:"POST",auth:activeToken});}catch{msg("ตั้งรหัสผ่านใหม่สำเร็จ แต่ยังยืนยันการยกเลิกเซสชันเดิมไม่ได้");}
  }catch(error){
   if(error.status===401||error.status===403){requestMode("ลิงก์หมดอายุหรือใช้ไม่ได้ กรุณาขอลิงก์ใหม่");}
   else if(error.code==="same_password"){msg("รหัสใหม่ต้องไม่เหมือนรหัสเดิม");}
   else if(error.code==="weak_password"){msg("ระบบยืนยันตัวตนยังไม่ยอมรับรหัสนี้ กรุณาใช้รหัสอย่างน้อย 8 ตัวอักษรที่เดายากขึ้น");}
   else {msg("ยังเปลี่ยนรหัสผ่านไม่ได้ กรุณาลองใหม่ หรือขอลิงก์ใหม่");}
  }
  finally{$("resetForm").reset();busy=false;$("save").disabled=false;}
 });
 window.addEventListener("pagehide",()=>{token=null;expires=0;$("resetForm").reset();$("resetForm").hidden=true;});
 window.addEventListener("pageshow",e=>{if(e.persisted)requestMode("กรุณาขอลิงก์กู้รหัสใหม่");});
 void init();
})();