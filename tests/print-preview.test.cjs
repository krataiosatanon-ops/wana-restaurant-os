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
  window.testToken='test-session';window.testPrintCalls=0;window.testCalls=[];window.testDeferred=[];window.testDefer=false;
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
   window.testCalls.push({path,method:options.method,token:options.token});
   if(options.method!=='GET'||options.token!=='test-session')throw Error('Only scoped read allowed');
   const url=new URL(path,'https://fixture.invalid'),table=url.pathname.split('/').pop();
   if(url.searchParams.get('store_id')!=='eq.'+id.store)throw Error('Missing store scope');
   if(!window.testDb[table])throw Error('Unexpected table '+table);
   let rows=window.testDb[table].filter(row=>Array.from(url.searchParams.entries()).every(([key,value])=>!value.startsWith('eq.')||String(row[key])===value.slice(3)));
   const inFilter=url.searchParams.get('order_item_id');if(inFilter?.startsWith('in.(')){const ids=inFilter.slice(4,-1).split(',');rows=rows.filter(row=>ids.includes(row.order_item_id));}
   rows=structuredClone(rows);if(window.testDefer)return new Promise(resolve=>window.testDeferred.push(()=>resolve(rows)));return rows;
  };
  window.testPermission={id:id.store,name:'WANA <b>Fixture</b>',orderRead,paymentRead,tableRead:true,menuRead:true};
 },{id,paymentRead,orderRead});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'wana-print.js'),'utf8')});
 await page.evaluate(()=>{window.testPrinter=window.createWanaPrint({request:window.testRequest,getToken:()=>window.testToken});window.testPrinter.open([window.testPermission]);});
 return {context,page,errors};
}
async function test(name,fn,options){let f;try{f=await fixture(options);await fn(f.page);assert.deepEqual(f.errors,[]);passed++;console.log('PASS '+name);}catch(e){failed.push({name,error:e.stack});console.error('FAIL '+name+'\n'+e.stack);}finally{if(f)await f.context.close();}}
async function preview(page,kind){assert.equal(await page.evaluate(({id,kind})=>window.testPrinter.preview({storeId:id.store,orderId:id.order,kind}),{id,kind}),true);}
async function main(){
 await test('Kitchen tickets use saved stations and omit cancelled lines',async page=>{
  await preview(page,'kitchen');assert.equal(await page.locator('.wana-print-sheet').count(),2);
  let text=await page.locator('#wanaPrintArea').textContent();assert.match(text,/ครัวอาหาร/);assert.match(text,/บาร์น้ำ/);assert.doesNotMatch(text,/ยกเลิกแล้ว/);assert.match(text,/รอส่งครัว/);
  await page.selectOption('#wanaPrintStation',id.bar);assert.equal(await page.locator('.wana-print-sheet').count(),1);
  text=await page.locator('#wanaPrintArea').textContent();assert.match(text,/อเมริกาโน่/);assert.doesNotMatch(text,/ครัวอาหาร/);
  const calls=await page.evaluate(()=>window.testCalls);assert.ok(calls.every(c=>c.method==='GET'));assert.ok(calls.every(c=>!c.path.includes('menu_items')&&!c.path.includes('menu_categories')));
 });
 await test('Customer preview calculates net total, partial paid, awaiting settlement, and cash change',async page=>{
  await preview(page,'customer');const text=await page.locator('#wanaPrintArea').textContent();
  for(const pattern of [/ชำระบางส่วน/,/ยอดสุทธิ140\.00/,/ยอดยืนยันชำระ120\.00/,/รับเงินจริง100\.00/,/คงเหลือ20\.00/,/ยอดสนับสนุนรอรับเงิน20\.00/,/รับเงินสด 100\.00 บาท · เงินทอน 40\.00 บาท/])assert.match(text,pattern);
 });
 await test('Cancelled whole order cannot print a kitchen ticket',async page=>{
  await page.evaluate(()=>{window.testDb.orders[0].status='cancelled';});
  await preview(page,'kitchen');assert.equal(await page.locator('.wana-print-sheet').count(),0);
  assert.match(await page.locator('#wanaPrintArea').textContent(),/บิลนี้ถูกยกเลิกแล้ว/);
  assert.equal(await page.locator('#wanaPrintNow').isDisabled(),true);assert.equal(await page.evaluate(()=>window.testPrintCalls),0);
 });
 await test('Preview handles unsafe text without executing HTML and prints only on explicit click',async page=>{
  await preview(page,'customer');assert.equal(await page.locator('#wanaPrintArea img,#wanaPrintArea svg,#wanaPrintArea script,#wanaPrintArea b').count(),0);
  assert.match(await page.locator('#wanaPrintArea').textContent(),/<img src=x onerror=alert\(1\)>/);
  assert.equal(await page.evaluate(()=>window.testPrintCalls),0);await page.click('#wanaPrintNow');assert.equal(await page.evaluate(()=>window.testPrintCalls),1);
  assert.match(await page.locator('#wanaPrintStatus').textContent(),/กรุณาตรวจใบที่เครื่องพิมพ์ด้วยตนเอง/);
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));assert.match(await page.locator('#wanaPrintStatus').textContent(),/ยังไม่ยืนยันผล/);
 });
 await test('No payment permission leaves payment status unknown and performs no payment read',async page=>{
  await preview(page,'customer');const text=await page.locator('#wanaPrintArea').textContent();assert.match(text,/ยังไม่ได้ตรวจสอบสถานะการชำระเงิน/);assert.doesNotMatch(text,/ยังไม่ชำระเงิน/);assert.doesNotMatch(text,/ยอดยืนยันชำระ/);
  assert.ok((await page.evaluate(()=>window.testCalls)).every(c=>!c.path.includes('/payments?')));
 },{paymentRead:false});
 await test('Unauthorized order preview is blocked before database access',async page=>{
  assert.equal(await page.evaluate(id=>window.testPrinter.preview({storeId:id.store,orderId:id.order,kind:'customer'}),id),false);
  assert.equal(await page.evaluate(()=>window.testCalls.length),0);assert.equal(await page.locator('#wanaPrintNow').isDisabled(),true);
 },{orderRead:false});
 await test('Logout invalidates an in-flight preview and removes its event listener',async page=>{
  await page.evaluate(id=>{window.testDefer=true;window.pendingPreview=window.testPrinter.preview({storeId:id.store,orderId:id.order,kind:'customer'});window.testToken=null;window.testPrinter.clear();window.testDeferred.splice(0).forEach(resolve=>resolve());},id);
  assert.equal(await page.evaluate(()=>window.pendingPreview),false);assert.equal(await page.locator('#wanaPrintArea .wana-print-sheet').count(),0);assert.equal(await page.locator('#wanaPrintNow').isDisabled(),true);
  const count=await page.evaluate(()=>window.testCalls.length);await page.evaluate(id=>window.dispatchEvent(new CustomEvent('wana:print-order',{detail:{storeId:id.store,orderId:id.order,kind:'customer'}})),id);assert.equal(await page.evaluate(()=>window.testCalls.length),count);
 });
 console.log(JSON.stringify({passed,failed:failed.length,runtime:'JSDOM; no hardware or live application access'},null,2));if(failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
