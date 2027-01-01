// Pure DOM tests; no live Supabase session, network, or physical printer access.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createDomBrowser}=require('./dom-harness.cjs');
const root=path.resolve(__dirname,'..'),uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const id={store:uuid(1),order:uuid(2),table:uuid(3),kitchen:uuid(4),bar:uuid(5),pizza:uuid(6),itemA:uuid(7),itemB:uuid(8),cancelled:uuid(9)};
let passed=0;const failed=[];const browser=createDomBrowser();
async function fixture({paymentRead=true,orderRead=true}={}){
 const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,'');
 await page.setContent(html);
 await page.evaluate(({id,paymentRead,orderRead})=>{
  window.testToken='test-session';window.testPrintCalls=0;window.testCalls=[];window.testDeferred=[];window.testDefer=false;window.testQrPayloads=[];
  window.testPromptpay={enabled:true,recipient_type:'mobile',recipient_id:'0000000000',display_name:'WANA <b>QR fixture</b>'};window.testSettingsFailure=false;window.testDeferSettings=false;
  window.HTMLCanvasElement.prototype.getContext=function(type){
   if(type!=='2d')throw Error('Unexpected canvas context');
   const draws=[];this.testDraws=draws;return {fillStyle:'#000',fillRect(x,y,width,height){draws.push({color:this.fillStyle,x,y,width,height});}};
  };
  const row=(x)=>({store_id:id.store,...x});
  window.testDb={
   orders:[row({id:id.order,order_no:101,table_id:id.table,channel:'dine_in',status:'open',created_at:'2026-12-27T12:00:00Z',note:'<svg onload=alert(1)>',discount:10,closed_at:null})],
   order_items:[row({id:id.itemA,order_id:id.order,station_id:id.kitchen,item_name:'<img src=x onerror=alert(1)>',quantity:2,unit_price:50,note:'แยกน้ำ',kitchen_status:'pending'}),row({id:id.itemB,order_id:id.order,station_id:id.bar,item_name:'อเมริกาโน่',quantity:1,unit_price:40,note:null,kitchen_status:'queued'}),row({id:id.cancelled,order_id:id.order,station_id:id.pizza,item_name:'ยกเลิกแล้ว',quantity:1,unit_price:100,kitchen_status:'cancelled'})],
   order_item_options:[row({id:'option-a',order_item_id:id.itemA,option_name:'<script>alert(1)</script>',price_delta:5})],
   kitchen_stations:[row({id:id.kitchen,name:'ครัวอาหาร'}),row({id:id.bar,name:'บาร์น้ำ'}),row({id:id.pizza,name:'ครัวพิซซ่า'})],
   payments:[row({id:'pay-a',order_id:id.order,method:'cash',amount:60,status:'confirmed',settlement_status:'received',cash_received:100,cash_change:40}),row({id:'pay-b',order_id:id.order,method:'transfer',amount:40,status:'confirmed',settlement_status:'received'}),row({id:'pay-c',order_id:id.order,method:'thai_chuai_thai_support',amount:20,status:'confirmed',settlement_status:'awaiting_settlement'}),row({id:'pay-d',order_id:id.order,method:'transfer',amount:20,status:'pending',settlement_status:'received'})],
   dining_tables:[row({id:id.table,name:'โต๊ะ 1'})]
  };
  window.testRequest=async(path,options={})=>{
   window.testCalls.push({path,method:options.method,token:options.token,body:options.body});
   if(options.token!=='test-session')throw Error('Session required');
   if(path==='/rest/v1/rpc/wana_promptpay_settings'){
    if(options.method!=='POST'||options.body?.p_store!==id.store)throw Error('Only scoped settings read allowed');
    if(window.testSettingsFailure)throw Error('Settings unavailable');
    const cfg=structuredClone(window.testPromptpay);if(window.testDeferSettings)return new Promise(resolve=>window.testDeferred.push(()=>resolve(cfg)));return cfg;
   }
   if(options.method!=='GET')throw Error('Only scoped read allowed');
   const url=new URL(path,'https://fixture.invalid'),table=url.pathname.split('/').pop();
   if(url.searchParams.get('store_id')!=='eq.'+id.store)throw Error('Missing store scope');
   if(!window.testDb[table])throw Error('Unexpected table '+table);
   let rows=window.testDb[table].filter(row=>Array.from(url.searchParams.entries()).every(([key,value])=>value.startsWith('eq.')?String(row[key])===value.slice(3):value.startsWith('in.(')?value.slice(4,-1).split(',').includes(String(row[key])):true));
   const inFilter=url.searchParams.get('order_item_id');if(inFilter?.startsWith('in.(')){const ids=inFilter.slice(4,-1).split(',');rows=rows.filter(row=>ids.includes(row.order_item_id));}
   rows=structuredClone(rows);if(window.testDefer)return new Promise(resolve=>window.testDeferred.push(()=>resolve(rows)));return rows;
  };
  window.testPermission={id:id.store,name:'WANA <b>Fixture</b>',orderRead,paymentRead,tableRead:true,menuRead:true};
 },{id,paymentRead,orderRead});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'vendor/qrcode.js'),'utf8')});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'wana-promptpay.js'),'utf8')});
 await page.evaluate(()=>{const original=window.WanaPromptPay.payload;window.WanaPromptPay.payload=(...args)=>{const value=original(...args);window.testQrPayloads.push(value);return value;};});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'wana-print.js'),'utf8')});
 await page.evaluate(()=>{window.testPrinter=window.createWanaPrint({request:window.testRequest,getToken:()=>window.testToken});window.testPrinter.open([window.testPermission]);});
 return {context,page,errors};
}
async function test(name,fn,options){let f;try{f=await fixture(options);await fn(f.page);assert.deepEqual(f.errors,[]);passed++;console.log('PASS '+name);}catch(e){failed.push({name,error:e.stack});console.error('FAIL '+name+'\n'+e.stack);}finally{if(f)await f.context.close();}}
async function preview(page,kind){assert.equal(await page.evaluate(({id,kind})=>window.testPrinter.preview({storeId:id.store,orderId:id.order,kind}),{id,kind}),true);}
function fields(payload){const result={};for(let i=0;i<payload.length;){const tag=payload.slice(i,i+2),length=Number(payload.slice(i+2,i+4));assert.ok(Number.isInteger(length)&&length>=0);result[tag]=payload.slice(i+4,i+4+length);i+=length+4;}return result;}
async function main(){
 await test('Combined discounted receipts and QR use only selected bills and exact remaining amount',async page=>{
  await page.evaluate(({id})=>{
   const store_id=id.store,second='00000000-0000-4000-8000-000000000020',secondItem='00000000-0000-4000-8000-000000000021',other='00000000-0000-4000-8000-000000000022';
   window.testDb.orders[0].discount=15;
   window.testDb.orders.push({...window.testDb.orders[0],id:second,order_no:102,discount:5.05,note:null},{...window.testDb.orders[0],id:other,order_no:103,discount:0,note:null});
   window.testDb.order_items.push({store_id,id:secondItem,order_id:second,station_id:id.kitchen,item_name:'Second selected meal',quantity:1,unit_price:50.50,kitchen_status:'queued'},{store_id,id:'00000000-0000-4000-8000-000000000023',order_id:other,station_id:id.kitchen,item_name:'Unselected meal',quantity:1,unit_price:1000,kitchen_status:'queued'});
   window.testDb.payments=[{store_id,id:'fixture-pay',order_id:id.order,method:'transfer',amount:50,status:'confirmed',settlement_status:'received'}];
  },{id});
  assert.equal(await page.evaluate(({id})=>window.testPrinter.preview({storeId:id.store,orderId:id.order,orderIds:[id.order,'00000000-0000-4000-8000-000000000020'],tableId:id.table,kind:'customer'}),{id}),true);
  const text=await page.locator('#wanaPrintArea').textContent();for(const p of [/รวมรายการ200\.50/,/ส่วนลด20\.05/,/ยอดสุทธิ180\.45/,/คงเหลือ130\.45/])assert.match(text,p);assert.doesNotMatch(text,/Unselected meal/);
  assert.equal(fields((await page.evaluate(()=>window.testQrPayloads)).at(-1))['54'],'130.45');assert.equal(await page.evaluate(()=>window.testPrintCalls),0);
 });
 await test('A new store preserves a prepared receipt and its store scope without another database read',async page=>{
  await preview(page,'customer');const calls=await page.evaluate(()=>window.testCalls.length);
  await page.evaluate(()=>window.testPrinter.refreshStores([window.testPermission,{...window.testPermission,id:'00000000-0000-4000-8000-000000000099',name:'Additional store'}]));
  assert.equal(await page.locator('#wanaPrintDialog').isVisible(),true);assert.equal(await page.locator('#wanaPrintNow').isDisabled(),false);assert.equal(await page.evaluate(()=>window.testCalls.length),calls);assert.match(await page.locator('#wanaPrintArea').textContent(),/WANA <b>Fixture<\/b>/);
 });
 await test('Removing financial read access closes the prior receipt instead of retaining payment details',async page=>{
  await preview(page,'customer');await page.evaluate(()=>window.testPrinter.refreshStores([{...window.testPermission,paymentRead:false}]));assert.equal(await page.locator('#wanaPrintDialog').isVisible(),false);assert.equal(await page.locator('#wanaPrintArea').textContent(),'');assert.equal(await page.locator('#wanaPrintNow').isDisabled(),true);
 });
 await test('Store access removal invalidates an in-flight receipt before it can become printable',async page=>{
  await page.evaluate(({id})=>{window.testDefer=true;window.testPending=window.testPrinter.preview({storeId:id.store,orderId:id.order,kind:'customer'});},{id});
  await page.waitForFunction(()=>window.testDeferred.length===4);await page.evaluate(()=>{window.testPrinter.refreshStores([]);window.testDeferred.splice(0).forEach(resolve=>resolve());});
  assert.equal(await page.evaluate(()=>window.testPending),false);assert.equal(await page.locator('#wanaPrintArea').textContent(),'');assert.equal(await page.locator('#wanaPrintNow').isDisabled(),true);
 });
 await test('Printing only appended item IDs excludes earlier food and performs no financial or order mutation',async page=>{
  assert.equal(await page.evaluate(({id})=>window.testPrinter.preview({storeId:id.store,orderId:id.order,kind:'kitchen',itemIds:[id.itemB],auto:true}),{id}),true);
  const text=await page.locator('#wanaPrintArea').textContent();assert.match(text,/รายการใหม่ที่เพิ่งส่งครัว/);assert.match(text,/อเมริกาโน่/);assert.doesNotMatch(text,/<img src=x/);assert.equal(await page.locator('.wana-print-item').count(),1);assert.ok((await page.evaluate(()=>window.testCalls)).every(c=>c.method==='GET'));assert.equal(await page.evaluate(()=>window.testPrintCalls),0);
 });
 await test('Repeated kitchen previews remain explicit reprints and do not resubmit an order',async page=>{
  await preview(page,'kitchen');await preview(page,'kitchen');assert.match(await page.locator('#wanaPrintArea').textContent(),/ตรวจ \/ พิมพ์ซ้ำ/);assert.ok((await page.evaluate(()=>window.testCalls)).every(c=>c.method==='GET'));assert.equal(await page.evaluate(()=>window.testPrintCalls),0);await page.click('#wanaPrintNow');assert.equal(await page.evaluate(()=>window.testPrintCalls),1);
 });
 console.log(JSON.stringify({passed,failed:failed.length,runtime:'JSDOM; synthetic data, no physical printer'},null,2));if(failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
