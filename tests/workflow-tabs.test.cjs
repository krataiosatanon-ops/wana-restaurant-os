// Isolated workflow tests. All requests use synthetic data; live access is forbidden.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const ids = {store:'00000000-0000-4000-8000-000000000001',station:'00000000-0000-4000-8000-000000000002',category:'00000000-0000-4000-8000-000000000003',item:'00000000-0000-4000-8000-000000000004',table:'00000000-0000-4000-8000-000000000005'};
function browser(){
  const errors=[], virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError', error=>errors.push(error.message));
  const html=read('index.html').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,'');
  const dom=new JSDOM(html,{url:'https://fixture.invalid/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
  const w=dom.window, d=w.document;
  w.structuredClone=structuredClone;w.AbortSignal=AbortSignal;w.scrollTo=()=>{};w.matchMedia=()=>({matches:false});
  w.HTMLElement.prototype.scrollIntoView=function(){};
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  w.fetch=()=>{throw Error('Live network forbidden');};
  d.getElementById('dashboard').hidden=false;
  const $=id=>d.getElementById(id);
  return {dom,w,d,$,errors,run:name=>w.eval(read(name)),close:()=>dom.window.close()};
}
async function menuFixture({write=true,owner=true,retryStore=false}={}){
  const f=browser(),{w,$}=f;const calls=[];
  const db={menu_categories:[{id:ids.category,name:'อาหาร',parent_id:null,station_id:ids.station,active:true,sort_order:0}],menu_items:[{id:ids.item,name:'สเต๊กหมู',category_id:ids.category,price:109,active:true}],kitchen_stations:[{id:ids.station,name:'ครัวอาหาร',active:true}],menu_option_groups:[],menu_options:[]};
  let createAttempts=0;
  const request=async(url,options={})=>{
    const name=url.split('?')[0].split('/').pop();calls.push({name,body:structuredClone(options.body),method:options.method||'GET'});
    if(options.token!=='synthetic-session')throw Error('Missing fixture token');
    if(name==='wana_create_store'){
      createAttempts++;if(retryStore&&createAttempts===1)throw Error('Simulated response loss');
      return {id:options.body.p_client_id,name:options.body.p_name,active:true,timezone:'Asia/Bangkok',existing:createAttempts>1};
    }
    if(options.method&&options.method!=='GET')throw Error('Unexpected mutation');
    if(!Object.hasOwn(db,name))throw Error('Unexpected table '+name);
    return structuredClone(db[name]);
  };
  f.run('wana-options.js');f.run('wana-menu.js');
  const app=w.createWanaMenu({request,getToken:()=> 'synthetic-session',uploadMenuPhoto:()=>{throw Error('No uploads');}});
  app.open([{id:ids.store,name:'WANA fixture',read:true,write,storeCreate:owner}]);
  for(let n=0;n<10&&$('menuStatus').textContent!=='เชื่อมข้อมูล Supabase แล้ว';n++)await tick();
  assert.equal($('menuStatus').textContent,'เชื่อมข้อมูล Supabase แล้ว');
  return {...f,calls,app};
}
async function loginFixture({role='owner'}={}){
  const f=browser(),{w,$}=f,calls=[],controllers={};
  const dbStores=[{id:ids.store,name:'WANA fixture',active:true}];
  const memberships=[{store_id:ids.store,role_id:'role-fixture'}];
  const permissionCodes=['menu.read','menu.write','tables.read','tables.write','orders.read','orders.write','payments.read','payments.write'];
  const db={menu_categories:[{id:ids.category,name:'อาหาร',parent_id:null,station_id:ids.station,active:true,sort_order:0}],menu_items:[{id:ids.item,name:'สเต๊กหมู',category_id:ids.category,price:109,active:true}],kitchen_stations:[{id:ids.station,name:'ครัวอาหาร',active:true}],menu_option_groups:[],menu_options:[]};
  w.fetch=async(url,options={})=>{
    const path=new URL(url).pathname,body=options.body?JSON.parse(options.body):undefined;
    calls.push({path,body});let value;
    if(path==='/functions/v1/wana-username-login')value={access_token:'synthetic-session',refresh_token:'synthetic-refresh',expires_in:3600};
    else if(path==='/auth/v1/user')value={id:'user-fixture'};
    else if(path==='/rest/v1/employees')value=[{id:'employee-fixture',username:'owner',display_name:'Fixture user',active:true}];
    else if(path==='/rest/v1/employee_stores')value=memberships;
    else if(path==='/rest/v1/stores')value=dbStores;
    else if(path==='/rest/v1/roles')value=[{id:'role-fixture',code:role}];
    else if(path==='/rest/v1/permissions')value=permissionCodes.map(code=>({id:code,code}));
    else if(path==='/rest/v1/role_permissions')value=permissionCodes.map(code=>({role_id:'role-fixture',permission_id:code}));
    else if(path==='/rest/v1/rpc/wana_create_store'){
      assert.equal(role,'owner');value={id:body.p_client_id,name:body.p_name};dbStores.push({...value,active:true});memberships.push({store_id:value.id,role_id:'role-fixture'});
    }else{const table=path.split('/').pop();if(!Object.hasOwn(db,table))throw Error('Unexpected fixture request '+path);value=db[table];}
    return {ok:true,status:200,json:async()=>structuredClone(value)};
  };
  for(const name of ['Orders','Payments','QrOrders','Reports','Print']){
    const state={opened:[],refreshed:[]};controllers[name]=state;
    w['createWana'+name]=()=>({open:list=>state.opened.push(structuredClone(list)),refreshStores:list=>state.refreshed.push(structuredClone(list)),clear:()=>{}});
  }
  f.run('wana-options.js');f.run('wana-menu.js');f.run('wana-login.js');
  $('username').value='owner';$('password').value='synthetic-test-password';
  $('loginForm').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));
  for(let n=0;n<30&&$('menuStatus').textContent!=='เชื่อมข้อมูล Supabase แล้ว';n++)await tick();
  assert.equal($('menuStatus').textContent,'เชื่อมข้อมูล Supabase แล้ว');
  return {...f,calls,controllers};
}
function visiblePanel(f,prefix,selected){
  for(const b of f.d.querySelectorAll('#'+prefix+'Tabs [role="tab"]')){
    const active=b.id===selected;
    assert.equal(b.getAttribute('aria-selected'),String(active));
    assert.equal(b.tabIndex,active?0:-1);
    assert.equal(f.$(b.getAttribute('aria-controls')).hidden,!active);
  }
}
const checks=[];const check=(name,fn)=>checks.push({name,fn});
check('menu subtabs preserve unsaved product fields and isolate modifier controls',async()=>{
  const f=await menuFixture();try{
    visiblePanel(f,'menu','menuProductsTab');
    f.$('menuName').value='รายการกำลังแก้';
    f.$('menuStationsTab').click();visiblePanel(f,'menu','menuStationsTab');
    assert.equal(f.$('modItem').closest('[role="tabpanel"]').id,'menuProductsPanel');
    assert.equal(f.$('menuStationList').textContent.includes('ครัวอาหาร'),true);
    f.$('menuProductsTab').click();assert.equal(f.$('menuName').value,'รายการกำลังแก้');
    f.$('menuStoresTab').click();
    f.$('menuStoresTab').dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    visiblePanel(f,'menu','menuStationsTab');
    assert.equal(f.d.activeElement.id,'menuStationsTab');assert.deepEqual(f.errors,[]);
  }finally{f.close();}
});
check('read-only staff can browse categories but cannot create stores or production stations',async()=>{
  const f=await menuFixture({write:false,owner:false});try{
    f.$('menuStoresTab').click();assert.equal(f.$('menuStoreForm').hidden,true);assert.equal(f.$('menuStorePermissionNote').hidden,false);
    f.$('menuNewStoreName').value='Forbidden';f.$('menuStoreForm').dispatchEvent(new f.w.Event('submit',{cancelable:true,bubbles:true}));
    f.$('menuStationName').value='Forbidden';f.$('menuStationForm').dispatchEvent(new f.w.Event('submit',{cancelable:true,bubbles:true}));
    await tick();assert.equal(f.calls.some(x=>x.method==='POST'),false);
    f.$('menuCategoriesTab').click();assert.equal(f.$('menuCategoriesPanel').hidden,false);assert.equal(f.$('menuMasterForms').hidden,true);assert.match(f.$('menuCategoryTree').textContent,/อาหาร/);
    assert.deepEqual(f.errors,[]);
  }finally{f.close();}
});
check('store creation retries the original request identity after a lost response',async()=>{
  const f=await menuFixture({retryStore:true});try{
    const events=[];f.w.addEventListener('wana:stores-changed',e=>events.push({...e.detail}));
    f.$('menuStoresTab').click();f.$('menuNewStoreName').value='สาขาใหม่';
    const submit=()=>f.$('menuStoreForm').dispatchEvent(new f.w.Event('submit',{cancelable:true,bubbles:true}));
    submit();await tick();assert.equal(f.$('menuNewStoreName').readOnly,true);
    assert.match(f.$('menuStoreCreateStatus').textContent,/ยังยืนยันผลไม่ได้/);
    submit();await tick();
    const writes=f.calls.filter(x=>x.name==='wana_create_store');assert.equal(writes.length,2);assert.deepEqual(writes[0].body,writes[1].body);
    assert.equal(events.length,1);assert.equal(events[0].storeId,writes[0].body.p_client_id);assert.equal(events[0].name,'สาขาใหม่');
    assert.equal(f.$('menuNewStoreName').readOnly,false);assert.deepEqual(f.errors,[]);
  }finally{f.close();}
});
check('owner permissions enable store creation and refresh every controller without reopening active work',async()=>{
  const f=await loginFixture();try{
    assert.equal(f.$('menuStoreForm').hidden,false);
    f.$('menuName').value='รายการยังไม่ได้บันทึก';
    f.$('menuStoresTab').click();f.$('menuNewStoreName').value='WANA สาขาใหม่';
    f.$('menuStoreForm').dispatchEvent(new f.w.Event('submit',{cancelable:true,bubbles:true}));
    for(let n=0;n<30&&f.controllers.Payments.refreshed.length===0;n++)await tick();
    const write=f.calls.find(x=>x.path==='/rest/v1/rpc/wana_create_store');assert.ok(write);
    assert.equal(f.$('menuStore').options.length,2);assert.equal(f.$('menuStore').value,ids.store);
    assert.equal(f.$('menuName').value,'รายการยังไม่ได้บันทึก');
    assert.match(f.$('menuStoreCreateStatus').textContent,/บันทึกร้านค้าแล้ว/);
    assert.match(f.$('memberships').textContent,/WANA สาขาใหม่/);
    for(const [name,c] of Object.entries(f.controllers)){
      assert.equal(c.opened.length,1,name+' must retain its active workflow');
      assert.equal(c.refreshed.length,1,name+' must receive updated stores');
      assert.equal(c.refreshed[0].some(s=>s.id===write.body.p_client_id),true,name+' must receive the created store');
    }
    assert.deepEqual(f.errors,[]);
  }finally{f.close();}
});
check('menu-write permission does not grant store creation to a non-owner',async()=>{
  const f=await loginFixture({role:'manager'});try{
    assert.equal(f.$('menuItemForm').hidden,false);assert.equal(f.$('menuStoreForm').hidden,true);
    f.$('menuNewStoreName').value='Forbidden';f.$('menuStoreForm').dispatchEvent(new f.w.Event('submit',{cancelable:true,bubbles:true}));await tick();
    assert.equal(f.calls.some(x=>x.path==='/rest/v1/rpc/wana_create_store'),false);assert.deepEqual(f.errors,[]);
  }finally{f.close();}
});
check('customer tabs separate order queue, table QR and daily rounds without losing draft times',async()=>{
  const f=browser();try{
    const board={tables:[{id:ids.table,name:'โต๊ะ 1',enabled:false,token:'fixture-qr'}],requests:[{id:'request-fixture',channel:'dine_in',table_name:'โต๊ะ 1',created_at:'2027-01-01T10:00:00+07:00',total:109,items:[{name:'สเต๊กหมู',quantity:1,price:109}]}],deliveries:[],delivery_link:{enabled:true,token:'fixture-delivery',local_today:'2027-01-01',default_rounds:[{cutoff:'13:00',dispatch:'14:00'}],day_overrides:{}}};
    const calls=[];f.run('wana-customer-admin.js');
    const app=f.w.createWanaQrOrders({getToken:()=> 'synthetic-session',request:async(url,options)=>{calls.push({url,body:options.body});if(!url.endsWith('wana_table_qr_board'))throw Error('No mutations expected');return structuredClone(board);}});
    app.open([{id:ids.store,name:'WANA fixture',tableRead:true,orderRead:true,orderWrite:true,menuRead:true}]);await tick();
    visiblePanel(f,'qr','qrOrdersTab');assert.match(f.$('qrOrdersTab').textContent,/\(1\)/);
    assert.equal(f.$('qrRequests').closest('[role="tabpanel"]').id,'qrOrdersPanel');assert.equal(f.$('qrTables').closest('[role="tabpanel"]').id,'qrTablesPanel');
    f.$('qrDeliveryTab').click();visiblePanel(f,'qr','qrDeliveryTab');
    const cutoff=f.d.querySelector('#deliveryCalendar input[type="time"]');cutoff.value='12:00';cutoff.dispatchEvent(new f.w.Event('input',{bubbles:true}));
    f.$('qrTablesTab').click();f.$('qrDeliveryTab').click();assert.equal(f.d.querySelector('#deliveryCalendar input[type="time"]').value,'12:00');
    app.refreshStores([{id:ids.store,name:'WANA fixture',tableRead:true,orderRead:true,orderWrite:true,menuRead:true},{id:'new-store-fixture',name:'New store',tableRead:true,orderRead:true,orderWrite:true,menuRead:true}]);
    assert.equal(f.$('qrStore').options.length,2);assert.equal(f.$('qrStore').value,ids.store);assert.equal(f.d.querySelector('#deliveryCalendar input[type="time"]').value,'12:00');
    assert.equal(f.$('deliveryCalendar').closest('[role="tabpanel"]').id,'qrDeliveryPanel');
    assert.equal(calls.length,1);assert.deepEqual(f.errors,[]);app.clear();
  }finally{f.close();}
});
check('kitchen entry is removed and navigation keeps all tables and cashier content in its own screen',async()=>{
  const f=browser();try{
    assert.equal(f.d.querySelector('#wanaNav [data-view="kitchen"]'),null);assert.equal(f.$('kitchenPanel'),null);assert.equal(read('index.html').includes('./wana-kitchen.js'),false);
    f.$('orderPanel').innerHTML='<div id="posTableTabs"></div><section id="posTableMonitor"><div id="posTables"></div><div id="posOpenOrders"></div></section><section id="posTableManage"><form id="posTableForm"></form></section><section id="posComposer"></section>';f.$('orderPanel').hidden=false;
    f.$('paymentPanel').innerHTML='<section><form id="ppForm"></form></section><section id="payCashierArea"><div id="payBills"></div><div id="payEditor"></div></section>';f.$('paymentPanel').hidden=false;
    f.run('wana-navigation.js');
    for(const id of ['posTableTabs','posTableMonitor','posTableManage'])assert.equal(f.$(id).dataset.area,'tables');
    assert.equal(f.$('payCashierArea').dataset.area,'cashier');
    f.d.querySelector('#wanaNav [data-view="sale"]').click();assert.equal(f.w.getComputedStyle(f.$('posTableTabs')).display,'none');
    f.d.querySelector('#wanaNav [data-view="tables"]').click();assert.notEqual(f.w.getComputedStyle(f.$('posTableTabs')).display,'none');assert.equal(f.w.getComputedStyle(f.$('posComposer')).display,'none');
    f.d.querySelector('#wanaNav [data-view="paymentSettings"]').click();assert.equal(f.w.getComputedStyle(f.$('payCashierArea')).display,'none');assert.deepEqual(f.errors,[]);
  }finally{f.close();}
});
(async()=>{let failed=0;for(const {name,fn} of checks){try{await fn();console.log('PASS '+name);}catch(e){failed++;console.error('FAIL '+name+'\n'+e.stack);}}console.log(`${checks.length-failed}/${checks.length} workflow tab checks passed`);if(failed)process.exitCode=1;})();
