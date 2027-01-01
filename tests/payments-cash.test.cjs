// Synthetic cash/transfer DOM tests; every RPC is handled in memory.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createDomBrowser}=require('./dom-harness.cjs');
const root=path.resolve(__dirname,'..'),store='00000000-0000-4000-8000-000000000001',order='00000000-0000-4000-8000-000000000002';
const browser=createDomBrowser();let passed=0;const failed=[];
async function fixture({write=true,failFirst=false}={}){
 const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,'');
 await page.setContent(html);
 await page.evaluate(({store,order,write,failFirst})=>{
  window.testCalls=[];window.testConfirmations=[];window.testRecordCalls=[];window.testQr=[];window.testPrintEvents=[];window.testToken='test-session';window.testFailFirst=failFirst;
  window.confirm=text=>{window.testConfirmations.push(text);return true;};
  window.addEventListener('wana:print-order',event=>window.testPrintEvents.push(event.detail));
  window.testBill={id:order,order_no:101,channel:'dine_in',table_name:'โต๊ะ 1',total:100.25,paid:0,received:0,remaining:100.25,can_close:false,payments:[]};
  window.testRequest=async(path,options={})=>{
   if(options.token!=='test-session'||options.method!=='POST'||options.body?.p_store!==store)throw Error('Missing authenticated store scope');
   const name=path.split('/').pop();window.testCalls.push({name,body:structuredClone(options.body)});
   if(name==='wana_payment_board')return [structuredClone(window.testBill)];
   if(name==='wana_promptpay_settings')return {configured:true,enabled:true,can_configure:false,recipient_type:'mobile',recipient_id:'0000000000',display_name:'Fixture only'};
   if(name==='wana_record_split_payment'){
    window.testRecordCalls.push(structuredClone(options.body));
    if(window.testFailFirst&&window.testRecordCalls.length===1)throw Error('Synthetic ambiguous network failure');
    const sum=options.body.p_lines.reduce((n,line)=>n+Math.round(Number(line.amount)*100),0);
    window.testBill.paid=sum/100;window.testBill.received=sum/100;window.testBill.remaining=(10025-sum)/100;
    return {batch_id:options.body.p_batch,remaining:window.testBill.remaining};
   }
   throw Error('Unexpected RPC '+name);
  };
  window.WanaPromptPay={payload(type,recipient,amount){window.testQr.push({type,recipient,amount});return 'fixture-qr';},render(canvas,payload){canvas.dataset.payload=payload;}};
  window.testPermission={id:store,name:'WANA Fixture',read:true,write,orderRead:true};
  document.getElementById('login').hidden=true;document.getElementById('dashboard').hidden=false;document.getElementById('dashboard').dataset.view='cashier';
 },{store,order,write,failFirst});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'wana-payments.js'),'utf8')});
 await page.evaluate(()=>{window.testPayments=window.createWanaPayments({request:window.testRequest,getToken:()=>window.testToken});window.testPayments.open([window.testPermission]);});
 await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('โหลดบิลล่าสุดแล้ว'));
 return {page,context,errors};
}
async function test(name,fn,opts){let f;try{f=await fixture(opts);await fn(f.page);assert.deepEqual(f.errors,[]);passed++;console.log('PASS '+name);}catch(e){failed.push({name,error:e.stack});console.error('FAIL '+name+'\n'+e.stack);}finally{if(f)await f.context.close();}}
const row=(page,n=0)=>page.locator('#payLines>.menu-card').nth(n);
async function edit(page){await page.getByRole('button',{name:'รับชำระ',exact:true}).click();}
async function cash(page,received,n=0){await row(page,n).locator('.cash-button').click();await page.fill('#cashReceived',received);await page.click('#cashApply');}
async function verified(page){await page.locator('#payVerified').check();}
async function submit(page){await verified(page);await page.click('#paySubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('บันทึกรับชำระแล้ว'));}
async function main(){
 await test('Method list offers cash and transfer, excludes card and other, and permits transfer without reference',async page=>{
  await edit(page);const methods=await row(page).locator('select option').evaluateAll(rows=>rows.map(r=>({id:r.value,name:r.textContent})));
  assert.deepEqual(methods.map(x=>x.id),['cash','transfer','thai_chuai_thai_customer','thai_chuai_thai_support']);assert.equal(methods.find(x=>x.id==='transfer').name,'เงินโอน');
  await row(page).locator('select').selectOption('transfer');assert.equal(await row(page).locator('.pp-button').isVisible(),true);await verified(page);assert.equal(await page.locator('#paySubmit').isDisabled(),false);
  await row(page).locator('.pp-button').click();assert.deepEqual(await page.evaluate(()=>window.testQr.map(x=>x.amount)),[10025]);assert.equal(await page.evaluate(()=>window.testRecordCalls.length),0);
 });
 await test('Cash tender above bill computes change while recorded amount stays at bill due',async page=>{
  await edit(page);await cash(page,'200');assert.match(await row(page).locator('.wana-cash-summary').textContent(),/เงินทอน 99\.75/);
  assert.equal(await page.evaluate(()=>window.testRecordCalls.length),0,'Cash dialog is not a payment submission');assert.equal(await page.evaluate(()=>document.getElementById('payVerified').checked),false);
  await submit(page);const line=(await page.evaluate(()=>window.testRecordCalls[0])).p_lines[0];assert.equal(Number(line.amount),100.25);assert.equal(line.cash_received,'200.00');
  assert.match((await page.evaluate(()=>window.testConfirmations)).at(-1),/เงินทอน 99\.75/);
 });
 await test('Exact cash needs confirmation and under-tender cannot be applied',async page=>{
  await edit(page);await row(page).locator('.cash-button').click();await page.fill('#cashReceived','99.00');assert.equal(await page.locator('#cashApply').isDisabled(),true);assert.match(await page.locator('#cashError').textContent(),/ยังไม่พอ/);
  await page.fill('#cashReceived','100.25');assert.equal(await page.locator('#cashApply').isDisabled(),false);assert.match(await page.locator('#cashChange').textContent(),/0\.00/);await page.click('#cashApply');
  assert.equal(await page.locator('#paySubmit').isDisabled(),true);await verified(page);assert.equal(await page.locator('#paySubmit').isDisabled(),false);
 });
 await test('Cash plus transfer split records allocations and cash tender separately',async page=>{
  await edit(page);await row(page).locator('input[type=number]').fill('40.25');await page.click('#payAdd');assert.equal(await row(page,1).locator('input[type=number]').getAttribute('aria-label'),'ยอดชำระ');
  assert.equal(await page.evaluate(()=>document.querySelectorAll('#payLines input[type=number]')[1].value),'60');
  await cash(page,'50');await submit(page);const lines=(await page.evaluate(()=>window.testRecordCalls[0])).p_lines;
  assert.equal(lines.length,2);assert.equal(lines[0].method,'cash');assert.equal(lines[0].amount,'40.25');assert.equal(lines[0].cash_received,'50.00');assert.equal(lines[1].method,'transfer');assert.equal(Number(lines[1].amount),60);assert.equal(lines[1].reference,'');assert.ok(!Object.hasOwn(lines[1],'cash_received'));
 });
 await test('Blank extra payment row reports its row and removal restores a valid form',async page=>{
  await edit(page);await row(page).locator('select').selectOption('transfer');await page.click('#payAdd');await verified(page);
  assert.equal(await page.locator('#paySubmit').isDisabled(),true);assert.match(await page.locator('#payError').textContent(),/ช่องทางที่ 2: กรอกยอดชำระ/);
  await row(page,1).getByRole('button',{name:'นำช่องทางออก',exact:true}).click();assert.equal(await page.evaluate(()=>document.getElementById('payVerified').checked),false);
  await verified(page);assert.equal(await page.locator('#paySubmit').isDisabled(),false);
 });
 await test('Editing an allocation invalidates old cash tender and verification',async page=>{
  await edit(page);await cash(page,'200');await verified(page);assert.equal(await page.locator('#paySubmit').isDisabled(),false);
  await row(page).locator('input[type=number]').fill('50');assert.equal(await page.locator('#paySubmit').isDisabled(),true);assert.equal(await page.evaluate(()=>document.getElementById('payVerified').checked),false);assert.match(await page.locator('#payError').textContent(),/กดรับเงินสด/);
 });
 await test('Retry after ambiguous failure reuses the same batch and immutable payment lines',async page=>{
  await edit(page);await row(page).locator('select').selectOption('transfer');await verified(page);await page.click('#paySubmit');
  await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ยังไม่ทราบผล'));
  assert.equal(await page.locator('#payCancel').isDisabled(),true);assert.equal(await row(page).locator('select').isDisabled(),true);assert.equal(await page.locator('#paySubmit').isDisabled(),false);
  await page.click('#paySubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('บันทึกรับชำระแล้ว'));
  const calls=await page.evaluate(()=>window.testRecordCalls);assert.equal(calls.length,2);assert.equal(calls[0].p_batch,calls[1].p_batch);assert.deepEqual(calls[0].p_lines,calls[1].p_lines);
 },{failFirst:true});
 await test('Thai project reference stays required; ordinary transfer reference stays optional',async page=>{
  await edit(page);await row(page).locator('select').selectOption('thai_chuai_thai_customer');await verified(page);assert.equal(await page.locator('#paySubmit').isDisabled(),true);assert.match(await page.locator('#payError').textContent(),/เลขอ้างอิงสิทธิ์โครงการ/);
  await row(page).locator('input[type=text]').fill('fixture-reference');await verified(page);assert.equal(await page.locator('#paySubmit').isDisabled(),false);
 });
 await test('Read-only cashier cannot take payment and receipt action is read-only event',async page=>{
  assert.equal(await page.getByRole('button',{name:'รับชำระ',exact:true}).count(),0);assert.equal(await page.locator('#paySubmit').isDisabled(),true);
  await page.getByRole('button',{name:'ดู / พิมพ์ใบลูกค้า',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.testPrintEvents),[{storeId:store,orderId:order,kind:'customer'}]);assert.equal(await page.evaluate(()=>window.testRecordCalls.length),0);
 },{write:false});
 console.log(JSON.stringify({passed,failed:failed.length,runtime:'JSDOM; synthetic RPC only'},null,2));if(failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
