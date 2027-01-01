"use strict";
(() => {
  const BASE="https://mmichtgmmtcntvashekb.supabase.co";
  const KEY="sb_publishable_lJEAv0vZVof6HYZF27xRww_G-a-OVH3";
  const $=id=>document.getElementById(id);
  const storageKey="wana.auth.v1";
  let accountUsername="", passwordBusy=false, session=null, expiryTimer=null, generation=0, storeRefreshSequence=0, otpEmail="", otpBusy=false, otpNextSend=0;
  const setText=(id,value)=>{$(id).textContent=String(value);};
  function message(value){setText("notice",value);}
  function renderList(id,rows){
    const target=$(id); target.replaceChildren();
    for(const row of rows){
      const li=document.createElement("li");li.textContent=row;target.append(li);
    }
  }
  async function request(path,{method="GET",body,token,signal,prefer,binary=false}={}){
    const headers={apikey:KEY,"Accept":"application/json"};
    if(body!==undefined)headers["Content-Type"]=binary?"image/jpeg":"application/json";
    if(token)headers.Authorization="Bearer "+token;
    if(prefer)headers.Prefer=prefer;
    const result=await fetch(BASE+path,{method,headers,body:body===undefined?undefined:binary?body:JSON.stringify(body),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal});
    if(!result.ok){let code="",decisionReason="";try{const data=await result.json();if(path==="/rest/v1/rpc/wana_decide_table_request")decisionReason=String(data.message||"");code=data.error_code||data.code||"";}catch{}throw Object.assign(new Error("Request failed"),{status:result.status,code,decisionReason});}
    return result.status===204?null:result.json();
  }
  const rows=(table,params,token)=>request("/rest/v1/"+table+"?"+new URLSearchParams(params),{token});
  async function uploadMenuPhoto(store,blob,token){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(store)||!token||blob?.type!=="image/jpeg"||blob.size<1||blob.size>2097152)throw Error("Invalid photo");
    const path=store+"/"+crypto.randomUUID()+".jpg";
    await request("/storage/v1/object/wana-menu-images/"+path,{method:"POST",body:blob,token,binary:true,signal:AbortSignal.timeout(45000)});
    return BASE+"/storage/v1/object/public/wana-menu-images/"+path;
  }
  const menu = typeof window.createWanaMenu==="function" && $("menuPanel") ? window.createWanaMenu({request,getToken:()=>session?.access_token,uploadMenuPhoto}) : null;
  const pos = typeof window.createWanaOrders==="function" && $("orderPanel") ? window.createWanaOrders({request,getToken:()=>session?.access_token}) : null;
  const payments = typeof window.createWanaPayments==="function" && $("paymentPanel") ? window.createWanaPayments({request,getToken:()=>session?.access_token}) : null;
  const qrOrders = typeof window.createWanaQrOrders==="function" && $("customerOrderPanel") ? window.createWanaQrOrders({request,getToken:()=>session?.access_token}) : null;
  const reports = typeof window.createWanaReports==="function" && $("reportPanel") ? window.createWanaReports({request,getToken:()=>session?.access_token}) : null;
  const printer = typeof window.createWanaPrint==="function" ? window.createWanaPrint({request,getToken:()=>session?.access_token}) : null;
  function resetOtp(){
    otpEmail="";otpBusy=false;
    if($("otpForm")){$("otpForm").reset();$("otpVerify").hidden=true;$("otpEmail").readOnly=false;$("otpSend").disabled=false;$("otpConfirm").disabled=false;}
  }
  function clearSession(){
    resetOtp();accountUsername="";resetPasswordDialog();
    try{sessionStorage.removeItem(storageKey);}catch{}
    generation++;storeRefreshSequence++;session=null;menu?.clear();pos?.clear();payments?.clear();reports?.clear();qrOrders?.clear();printer?.clear();clearTimeout(expiryTimer);expiryTimer=null;
    $("dashboard").hidden=true;$("login").hidden=false;$("directory").hidden=true;
    $("password").value="";$("loginButton").disabled=false;
    setText("identity","");renderList("memberships",[]);renderList("staffList",[]);
  }
  async function logout(){
    const token=session?.access_token;clearSession();message("ออกจากระบบแล้ว");
    if(token){try{await request("/auth/v1/logout?scope=local",{method:"POST",token});}catch{message("ออกจากระบบบนอุปกรณ์นี้แล้ว แต่ยังยืนยันการยกเลิกเซสชันบนเซิร์ฟเวอร์ไม่ได้");}}
  }
  async function showAccount(token){
    const user=await request("/auth/v1/user",{token});
    if(!user?.id)throw new Error("No user");
    const employee=(await rows("employees",{select:"id,username,display_name,active",auth_user_id:"eq."+user.id,limit:"1"},token))[0];
    if(!employee||employee.active!==true)throw new Error("Inactive");
    const memberships=await rows("employee_stores",{select:"store_id,role_id",employee_id:"eq."+employee.id},token);
    if(!memberships.length)throw new Error("No membership");
    const [roles,stores,rolePerms,permissions]=await Promise.all([
      rows("roles",{select:"id,code"},token),
      rows("stores",{select:"id,name,active"},token),
      rows("role_permissions",{select:"role_id,permission_id"},token),
      rows("permissions",{select:"id,code"},token)
    ]);
    const roleById=new Map(roles.map(x=>[x.id,x.code]));
    const activeStores=new Map(stores.filter(x=>x.active===true).map(x=>[x.id,x.name]));
    const allowed=memberships.filter(x=>activeStores.has(x.store_id)&&roleById.has(x.role_id));
    if(!allowed.length)throw new Error("No active store");
    const permissionById=new Map(permissions.map(x=>[x.id,x.code]));
    const hasStaffRead=allowed.some(m=>rolePerms.some(p=>p.role_id===m.role_id&&permissionById.get(p.permission_id)==="staff.read"));
    let staff=[];
    if(hasStaffRead){
      const directory=await rows("employees",{select:"username,display_name,active",order:"display_name.asc",limit:"200"},token);
      staff=directory.map(x=>(x.display_name||x.username)+" · "+x.username+" · "+(x.active?"เปิดใช้งาน":"ปิดใช้งาน"));
    }
    const has=(id,code)=>allowed.some(m=>m.store_id===id&&rolePerms.some(p=>p.role_id===m.role_id&&permissionById.get(p.permission_id)===code));
    const menuStores=Array.from(activeStores,([id,name])=>({id,name,read:has(id,"menu.read"),write:has(id,"menu.write"),storeCreate:allowed.some(m=>m.store_id===id&&roleById.get(m.role_id)==="owner")}));
    const posStores=Array.from(activeStores,([id,name])=>({id,name,tableRead:has(id,"tables.read"),tableWrite:has(id,"tables.write"),orderRead:has(id,"orders.read"),orderWrite:has(id,"orders.write"),orderCancel:has(id,"orders.cancel"),menuRead:has(id,"menu.read"),paymentRead:has(id,"payments.read"),paymentWrite:has(id,"payments.write")}));
    const paymentStores=Array.from(activeStores,([id,name])=>({id,name,orderRead:has(id,"orders.read"),read:has(id,"payments.read"),write:has(id,"payments.write")}));
    const printStores=Array.from(activeStores,([id,name])=>({id,name,orderRead:has(id,"orders.read"),paymentRead:has(id,"payments.read"),tableRead:has(id,"tables.read"),menuRead:has(id,"menu.read")}));
    return {employee,menuStores,posStores,paymentStores,printStores,isOwner:allowed.some(m=>roleById.get(m.role_id)==="owner"),labels:allowed.map(m=>activeStores.get(m.store_id)+" · "+roleById.get(m.role_id)),hasStaffRead,staff};
  }
  function remember(result){
    session={access_token:result.access_token,refresh_token:result.refresh_token};
    try{sessionStorage.setItem(storageKey,JSON.stringify(session));}catch{}
    clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>void refresh(),Math.max(5000,(Number(result.expires_in)||3600)*1000-120000));
  }
  async function refresh(restore=false){
    const attempt=generation;
    try{
      const result=await request("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:{refresh_token:session.refresh_token},signal:AbortSignal.timeout(15000)});
      if(attempt!==generation)return;
      if(!result?.access_token||!result?.refresh_token)throw Error("Invalid session");
      remember(result);
      if(restore){const account=await showAccount(result.access_token);if(attempt===generation)presentAccount(account,result);}
    }catch(e){if(attempt!==generation)return;if(e.status===400||e.status===401||e.status===403){clearSession();message("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");}else{message("เชื่อมต่อไม่ได้ กำลังลองใหม่");expiryTimer=setTimeout(()=>void refresh(restore),15000);}}
  }
  function presentAccount(account,result){
    resetOtp();
      remember(result);accountUsername=account.employee.username;
      setText("identity",(account.employee.display_name||account.employee.username)+" · "+account.employee.username);
      renderList("memberships",account.labels);
      $("directory").hidden=!account.hasStaffRead;
      if(account.hasStaffRead)renderList("staffList",account.staff.length?account.staff:["ไม่มีข้อมูลพนักงานที่มีสิทธิ์ดู"]);
      $("login").hidden=true;$("dashboard").hidden=false;message("เข้าสู่ระบบสำเร็จ");
      printer?.open(account.printStores);menu?.open(account.menuStores);pos?.open(account.posStores);payments?.open(account.paymentStores);reports?.open(account.paymentStores);qrOrders?.open(account.posStores);
  }
  $("loginForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if($("loginButton").disabled||otpBusy)return;
    const username=$("username").value.trim().toLowerCase(),password=$("password").value;
    if(!/^[a-z0-9_.-]{1,64}$/.test(username)||!password){message("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน");return;}
    $("loginButton").disabled=true;message("กำลังตรวจสอบบัญชี...");
    const attempt=++generation;
    let issuedToken=null;
    try{
      const result=await request("/functions/v1/wana-username-login",{method:"POST",body:{username,password},signal:AbortSignal.timeout(15000)});
      $("password").value="";
      if(!result?.access_token||!result?.refresh_token)throw new Error("No token");
      issuedToken=result.access_token;
      const account=await showAccount(issuedToken);
      if(attempt!==generation)throw new Error("Cancelled");
      presentAccount(account,result);
    }catch(error){
      if(issuedToken){try{await request("/auth/v1/logout?scope=local",{method:"POST",token:issuedToken});}catch{}}
      if(attempt===generation){clearSession();message(error.status===401?"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือมีการลองเข้าสู่ระบบมากเกินไป":"ไม่สามารถเข้าสู่ระบบหรือโหลดสิทธิ์ได้ กรุณาลองใหม่");}
    }finally{$("password").value="";$("loginButton").disabled=false;}
  });
  if($("otpForm")){
    $("otpSend").addEventListener("click",async()=>{
      if(otpBusy||$("loginButton").disabled)return;
      if(Date.now()<otpNextSend){message("กรุณารออย่างน้อย 60 วินาทีก่อนขอรหัสใหม่");return;}
      const email=$("otpEmail").value.trim();
      if(!$("otpEmail").checkValidity()||!email){$("otpEmail").reportValidity();return;}
      const attempt=++generation;
      otpBusy=true;$("otpSend").disabled=true;$("otpConfirm").disabled=true;
      try{
        await request("/auth/v1/otp",{method:"POST",body:{email,create_user:false},signal:AbortSignal.timeout(15000)});
        if(attempt!==generation)return;
        otpEmail=email;otpNextSend=Date.now()+60000;
        $("otpEmail").readOnly=true;$("otpVerify").hidden=false;$("otpCode").value="";
        message("หากอีเมลนี้มีสิทธิ์เข้าสู่ระบบและส่งอีเมลได้ กรุณาตรวจกล่องจดหมายหรือสแปม");
      }catch{
        if(attempt===generation)message("ยังส่งรหัสไม่ได้ กรุณาตรวจอีเมลหรือการตั้งค่าระบบ แล้วลองใหม่");
      }finally{if(attempt===generation){otpBusy=false;$("otpSend").disabled=false;$("otpConfirm").disabled=false;}}
    });
    $("otpChange").addEventListener("click",()=>{if(!otpBusy){resetOtp();message("กรอกอีเมลที่ลงทะเบียนไว้กับบัญชี Owner");}});
    $("otpForm").addEventListener("submit",async event=>{
      event.preventDefault();
      if(otpBusy||$("loginButton").disabled||!otpEmail)return;
      const code=$("otpCode").value.trim();
      if(!/^[0-9]{6,8}$/.test(code)){message("กรุณากรอกรหัส OTP 6–8 หลักตามอีเมล");return;}
      otpBusy=true;$("otpConfirm").disabled=true;$("otpSend").disabled=true;
      const attempt=++generation;
      let token=null;
      try{
        const result=await request("/auth/v1/verify",{method:"POST",body:{email:otpEmail,token:code,type:"email"},signal:AbortSignal.timeout(15000)});
        if(!result?.access_token)throw new Error("No session");
        token=result.access_token;
        const account=await showAccount(token);
        if(attempt!==generation||!account.isOwner)throw new Error("Not authorized");
        presentAccount(account,result);
      }catch{
        if(token){try{await request("/auth/v1/logout?scope=local",{method:"POST",token});}catch{}}
        if(attempt===generation)message("รหัสไม่ถูกต้อง หมดอายุ หรือบัญชีไม่มีสิทธิ์ Owner");
      }finally{if(attempt===generation){$("otpCode").value="";otpBusy=false;$("otpConfirm").disabled=false;$("otpSend").disabled=false;}}
    });
  }
  function resetPasswordDialog(){
    const dialog=$("changePasswordDialog");
    $("changePasswordForm")?.reset();passwordBusy=false;
    if($("changePasswordSave"))$("changePasswordSave").disabled=false;
    if($("changePasswordClose"))$("changePasswordClose").disabled=false;
    if($("changePasswordStatus"))setText("changePasswordStatus","");
    if(dialog?.open)dialog.close();
  }
  if($("changePasswordDialog")){
    const dialog=$("changePasswordDialog"), form=$("changePasswordForm");
    const status=s=>setText("changePasswordStatus",s);
    $("changePasswordButton").addEventListener("click",()=>{
      if(!session?.access_token||!accountUsername||passwordBusy)return;
      resetPasswordDialog();dialog.showModal();
    });
    $("changePasswordClose").addEventListener("click",()=>{if(!passwordBusy)resetPasswordDialog();});
    dialog.addEventListener("cancel",e=>{if(passwordBusy)e.preventDefault();else resetPasswordDialog();});
    form.addEventListener("submit",async e=>{
      e.preventDefault();
      if(passwordBusy||!session?.access_token||!accountUsername)return;
      const current=$("oldAccountPassword").value,password=$("newAccountPassword").value;
      if(password.length<8){status("กรุณาตั้งรหัสผ่านอย่างน้อย 8 ตัวอักษร");return;}
      if(password!==$("confirmAccountPassword").value){status("รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน");return;}
      if(current===password){status("รหัสใหม่ต้องไม่เหมือนรหัสเดิม");return;}
      const attempt=generation, initialToken=session.access_token, username=accountUsername;
      passwordBusy=true;$("changePasswordSave").disabled=true;$("changePasswordClose").disabled=true;
      let verifiedToken=null, phase="verify", updated=false;
      try{
        status("กำลังตรวจสอบรหัสผ่านปัจจุบัน...");
        const original=await request("/auth/v1/user",{token:initialToken,signal:AbortSignal.timeout(15000)});
        const result=await request("/functions/v1/wana-username-login",{method:"POST",body:{username,password:current},signal:AbortSignal.timeout(15000)});
        verifiedToken=result?.access_token;
        if(!verifiedToken)throw Error("No verified token");
        const verified=await request("/auth/v1/user",{token:verifiedToken,signal:AbortSignal.timeout(15000)});
        if(!original?.id||original.id!==verified?.id||attempt!==generation)throw Error("Account mismatch");
        phase="update";status("กำลังบันทึกรหัสผ่านใหม่...");
        await request("/auth/v1/user",{method:"PUT",token:verifiedToken,body:{password},signal:AbortSignal.timeout(15000)});
        updated=true;
        let revoked=true;
        try{await request("/auth/v1/logout?scope=global",{method:"POST",token:verifiedToken,signal:AbortSignal.timeout(15000)});}catch{revoked=false;}
        if(attempt===generation){clearSession();message(revoked?"เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบด้วยรหัสใหม่":"เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบใหม่ (ยังยืนยันการยกเลิกเซสชันเดิมไม่ได้)");}
      }catch(error){
        if(attempt!==generation)return;
        if(phase==="verify")status(error.status===401?"รหัสผ่านปัจจุบันไม่ถูกต้อง หรือมีการลองเข้าสู่ระบบมากเกินไป":"ยังยืนยันบัญชีไม่ได้ กรุณาลองใหม่หรือกู้รหัสผ่านทางอีเมล");
        else if(error.code==="same_password")status("รหัสใหม่ต้องไม่เหมือนรหัสเดิม");
        else if(error.code==="weak_password")status("ระบบยืนยันตัวตนยังไม่ยอมรับรหัสนี้ กรุณาใช้รหัสที่เดายากขึ้น");
        else status("ยังยืนยันการบันทึกไม่ได้ หากลองใหม่ไม่สำเร็จให้เข้าสู่ระบบด้วยรหัสใหม่หรือกู้รหัสผ่าน");
      }finally{
        if(verifiedToken&&!updated){try{await request("/auth/v1/logout?scope=local",{method:"POST",token:verifiedToken,signal:AbortSignal.timeout(15000)});}catch{}}
        if(attempt===generation){form.reset();passwordBusy=false;$("changePasswordSave").disabled=false;$("changePasswordClose").disabled=false;}
      }
    });
  }
  window.addEventListener("wana:menu-changed",()=>{$("posReload")?.click();});
  window.addEventListener("wana:stores-changed",async()=>{
    if(!session?.access_token)return;
    const attempt=generation,sequence=++storeRefreshSequence,token=session.access_token;
    try{
      const account=await showAccount(token);
      if(attempt!==generation||sequence!==storeRefreshSequence||!session)return;
      renderList("memberships",account.labels);
      $("directory").hidden=!account.hasStaffRead;
      renderList("staffList",account.hasStaffRead?(account.staff.length?account.staff:["ไม่มีข้อมูลพนักงานที่มีสิทธิ์ดู"]):[]);
      // Refresh choices without reopening controllers, which would discard active work.
      menu?.refreshStores?.(account.menuStores);pos?.refreshStores?.(account.posStores);
      payments?.refreshStores?.(account.paymentStores);reports?.refreshStores?.(account.paymentStores);
      qrOrders?.refreshStores?.(account.posStores);printer?.refreshStores?.(account.printStores);
    }catch{
      if(attempt===generation&&sequence===storeRefreshSequence)message("บันทึกร้านค้าแล้ว แต่ยังโหลดสิทธิ์ร้านใหม่ในทุกหน้าไม่ได้ กรุณาจบรายการค้างก่อนออกและเข้าสู่ระบบใหม่");
    }
  });
  $("logoutButton").addEventListener("click",()=>{void logout();});
  try{const saved=JSON.parse(sessionStorage.getItem(storageKey)||"null");if(saved?.refresh_token){session=saved;message("กำลังคืนสถานะเข้าสู่ระบบ...");void refresh(true);}}catch{}
})();
