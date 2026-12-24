"use strict";
(() => {
  const BASE="https://mmichtgmmtcntvashekb.supabase.co";
  const KEY="sb_publishable_lJEAv0vZVof6HYZF27xRww_G-a-OVH3";
  const $=id=>document.getElementById(id);
  let session=null, expiryTimer=null, generation=0;
  const setText=(id,value)=>{$(id).textContent=String(value);};
  function message(value){setText("notice",value);}
  function renderList(id,rows){
    const target=$(id); target.replaceChildren();
    for(const row of rows){
      const li=document.createElement("li");li.textContent=row;target.append(li);
    }
  }
  async function request(path,{method="GET",body,token,signal}={}){
    const headers={apikey:KEY,"Accept":"application/json"};
    if(body!==undefined)headers["Content-Type"]="application/json";
    if(token)headers.Authorization="Bearer "+token;
    const result=await fetch(BASE+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal});
    if(!result.ok)throw Object.assign(new Error("Request failed"),{status:result.status});
    return result.status===204?null:result.json();
  }
  const rows=(table,params,token)=>request("/rest/v1/"+table+"?"+new URLSearchParams(params),{token});
  function clearSession(){
    generation++;session=null;clearTimeout(expiryTimer);expiryTimer=null;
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
    return {employee,labels:allowed.map(m=>activeStores.get(m.store_id)+" · "+roleById.get(m.role_id)),hasStaffRead,staff};
  }
  $("loginForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if($("loginButton").disabled)return;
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
      session={access_token:issuedToken};
      // Keep tokens in memory only; do not store credentials or refresh tokens.
      expiryTimer=setTimeout(()=>{void logout();},15*60*1000);
      setText("identity",(account.employee.display_name||account.employee.username)+" · "+account.employee.username);
      renderList("memberships",account.labels);
      $("directory").hidden=!account.hasStaffRead;
      if(account.hasStaffRead)renderList("staffList",account.staff.length?account.staff:["ไม่มีข้อมูลพนักงานที่มีสิทธิ์ดู"]);
      $("login").hidden=true;$("dashboard").hidden=false;message("เข้าสู่ระบบสำเร็จ");
    }catch(error){
      if(issuedToken){try{await request("/auth/v1/logout?scope=local",{method:"POST",token:issuedToken});}catch{}}
      if(attempt===generation){clearSession();message(error.status===401?"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือมีการลองเข้าสู่ระบบมากเกินไป":"ไม่สามารถเข้าสู่ระบบหรือโหลดสิทธิ์ได้ กรุณาลองใหม่");}
    }finally{$("password").value="";$("loginButton").disabled=false;}
  });
  $("logoutButton").addEventListener("click",()=>{void logout();});
  window.addEventListener("pagehide",()=>{clearSession();});
  window.addEventListener("pageshow",event=>{if(event.persisted){clearSession();message("กรุณาเข้าสู่ระบบอีกครั้ง");}});
})();