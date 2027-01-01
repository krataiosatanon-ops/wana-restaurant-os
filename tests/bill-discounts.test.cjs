// Behavioral DOM checks for cashier discounts. Every API and receipt is synthetic.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createDomBrowser}=require('./dom-harness.cjs');
const root=path.resolve(__dirname,'..'),browser=createDomBrowser();
const store='00000000-0000-4000-8000-000000000001',table='00000000-0000-4000-8000-000000000010';
const oid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bill=(n,subtotal,extra={})=>({id:oid(n),order_no:n,channel:'takeaway',table_id:null,table_name:null,status:'open',subtotal,discount:0,total:subtotal,paid:0,received:0,remaining:subtotal,has_payment:false,can_close:false,revision:String(n).padStart(32,'0'),payments:[],...extra});
let passed=0,failed=0;
async function fixture(config={}){
 const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent(fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,''));
 await page.evaluate(({store,config})=>{
  window.testToken='fixture-session';window.testBills=structuredClone(config.bills);window.testCalls=[];window.testDiscounts=[];window.testPayments=[];window.testClosed=[];window.testQr=[];window.testConfirm=[];
  window.testDiscountFailure=config.discountFailure||'';window.testPaymentFailure=config.paymentFailure||'';
  window.testPermission={id:store,name:'WANA Fixture',read:true,write:config.write!==false,orderRead:true};
  window.testLedger={};window.testRevision=900;window.confirm=text=>{window.testConfirm.push(text);return true;};
  window.testRequest=async(path,options={})=>{
   if(options.token!=='fixture-session'||options.method!=='POST'||options.body?.p_store!==store)throw Error('Missing authenticated store scope');
   const name=path.split('/').pop(),p=structuredClone(options.body);window.testCalls.push({name,body:p});
   if(name==='wana_payment_board')return structuredClone(window.testBills);
   if(name==='wana_promptpay_settings')return {configured:true,enabled:true,can_configure:false,recipient_type:'mobile',recipient_id:'0000000000',display_name:'Fixture account'};
   if(name==='wana_set_bill_discount'){
    window.testDiscounts.push(p);
    if(window.testLedger[p.p_request])return structuredClone(window.testLedger[p.p_request]);
    if(window.testDiscountFailure==='stale'){const error=Error('Bill changed');error.status=409;throw error;}
    const rows=p.p_order_ids.map(id=>window.testBills.find(b=>b.id===id));
    if(rows.some(b=>!b||b.has_payment||b.paid>0||p.p_expected.find(x=>x.order_id===b.id)?.revision!==b.revision)){const error=Error('Stale bill');error.status=409;throw error;}
    const subtotal=rows.reduce((n,b)=>n+Math.round(b.subtotal*100),0),discount=p.p_type==='percent'?Math.round(subtotal*Number(p.p_value)/100):Math.round(Number(p.p_value)*100);
    let allocated=0,cumulative=0;
    for(const b of rows){cumulative+=Math.round(b.subtotal*100);const next=Math.floor(discount*cumulative/subtotal),amount=next-allocated;allocated=next;b.discount=amount/100;b.discount_type=p.p_type;b.discount_value=p.p_type==='percent'?Number(p.p_value):amount/100;b.total=(Math.round(b.subtotal*100)-amount)/100;b.remaining=b.total;b.can_close=b.total===0;b.revision=String(++window.testRevision).padStart(32,'0');}
    const result={request_id:p.p_request,orders:structuredClone(rows),subtotal:subtotal/100,discount:discount/100,total:(subtotal-discount)/100};window.testLedger[p.p_request]=result;
    if(window.testDiscountFailure==='ambiguous'){window.testDiscountFailure='';throw Error('Response lost after commit');}
    return structuredClone(result);
   }
   if(['wana_record_split_payment','wana_record_selected_table_payment','wana_record_table_payment'].includes(name)){
    window.testPayments.push({name,body:p});
    if(window.testLedger[p.p_batch])return structuredClone(window.testLedger[p.p_batch]);
    const plan=p.p_plan||[{order_id:p.p_order,lines:p.p_lines}];
    for(const line of plan){const b=window.testBills.find(b=>b.id===line.order_id);const amount=line.lines.reduce((sum,x)=>sum+Math.round(Number(x.amount)*100),0);b.paid=amount/100;b.received=amount/100;b.remaining=(Math.round(b.total*100)-amount)/100;b.status=b.remaining===0?'completed':b.status;b.has_payment=!!amount;b.can_close=false;b.revision=String(++window.testRevision).padStart(32,'0');}
    const result={batch_id:p.p_batch,remaining:0};window.testLedger[p.p_batch]=result;
    if(window.testPaymentFailure==='ambiguous'){window.testPaymentFailure='';throw Error('Payment response lost');}
    return result;
   }
   if(name==='wana_close_paid_order'){const b=window.testBills.find(b=>b.id===p.p_order);if(b.remaining!==0)throw Error('Balance due');b.status='completed';b.can_close=false;window.testClosed.push(p.p_order);return {id:p.p_order,status:'completed'};}
   throw Error('Unexpected RPC '+name);
  };
  window.WanaPromptPay={payload(type,recipient,amount){window.testQr.push(amount);return 'fixture';},render(canvas,payload){canvas.dataset.payload=payload;}};
  document.getElementById('login').hidden=true;document.getElementById('dashboard').hidden=false;document.getElementById('dashboard').dataset.view='cashier';
 },{store,config:{bills:[bill(101,100.25)],...config}});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'wana-payments.js'),'utf8')});
 await page.evaluate(()=>{window.testController=window.createWanaPayments({request:window.testRequest,getToken:()=>window.testToken});window.testController.open([window.testPermission]);});
 await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('โหลดบิลล่าสุดแล้ว'));
 return {context,page,errors};
}
async function test(name,fn,config){let f;try{f=await fixture(config);await fn(f.page);assert.deepEqual(f.errors,[]);passed++;console.log('PASS '+name);}catch(e){failed++;console.error('FAIL '+name+'\n'+e.stack);}finally{await f?.context.close();}}
const row=(page,n=0)=>page.locator('#payLines>.menu-card').nth(n);
const edit=page=>page.getByRole('button',{name:'รับชำระ',exact:true}).click();
async function discount(page,type,value){await page.selectOption('#payDiscountType',type);await page.fill('#payDiscountValue',value);await page.click('#payDiscountApply');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('บันทึกส่วนลดแล้ว'));}
async function transfer(page){await row(page).locator('select').selectOption('transfer');await page.locator('#payVerified').check();await page.click('#paySubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('บันทึกรับชำระแล้ว'));}
async function main(){
 await test('Fixed discount resets cash tender and charges exact net amount',async page=>{
  await edit(page);await row(page).locator('.cash-button').click();await page.fill('#cashReceived','200');await page.click('#cashApply');
  await discount(page,'baht','10.25');assert.match(await page.locator('#payBillTotals').textContent(),/ยอดสุทธิ 90\.00/);assert.match(await row(page).locator('.wana-cash-summary').textContent(),/ยังไม่ได้ยืนยัน/);
  await row(page).locator('.cash-button').click();await page.fill('#cashReceived','100');await page.click('#cashApply');assert.match(await row(page).locator('.wana-cash-summary').textContent(),/เงินทอน 10\.00/);
  await page.locator('#payVerified').check();await page.click('#paySubmit');await page.waitForFunction(()=>window.testPayments.length===1);
  const x=await page.evaluate(()=>({discount:window.testDiscounts[0],pay:window.testPayments[0].body.p_lines[0]}));assert.equal(x.discount.p_value,'10.25');assert.equal(x.pay.amount,'90');assert.equal(x.pay.cash_received,'100.00');assert.match(x.pay.expected_revision,/^0+901$/);
 });
 await test('Fractional percentage generates QR for rounded saved net total',async page=>{
  await edit(page);await discount(page,'percent','12.50');assert.match(await page.locator('#payBillTotals').textContent(),/ส่วนลดที่บันทึก 12\.53.*ยอดสุทธิ 87\.72/);
  await row(page).locator('select').selectOption('transfer');await row(page).locator('.pp-button').click();assert.deepEqual(await page.evaluate(()=>window.testQr),[8772]);assert.equal(await page.evaluate(()=>window.testPayments.length),0);
 });
 await test('Invalid or unsaved discounts block payment and QR without sending a mutation',async page=>{
  await edit(page);await row(page).locator('select').selectOption('transfer');await row(page).locator('.pp-button').click();
  await page.fill('#payDiscountValue','10');assert.equal(await row(page).locator('.pp-code').isVisible(),false);assert.equal(await row(page).locator('.pp-button').isDisabled(),true);assert.equal(await page.locator('#paySubmit').isDisabled(),true);
  for(const [type,value] of [['baht','100.26'],['percent','100.01'],['baht','-1'],['baht','1.001']]){await page.selectOption('#payDiscountType',type);await page.fill('#payDiscountValue',value);assert.equal(await page.locator('#payDiscountApply').isDisabled(),true);}
  assert.equal(await page.evaluate(()=>window.testDiscounts.length),0);
 });
 await test('Pending payments disable discounts even when confirmed paid amount is zero',async page=>{await edit(page);assert.equal(await page.locator('#payDiscountValue').isDisabled(),true);assert.equal(await page.locator('#payDiscountApply').isDisabled(),true);},{bills:[bill(101,100.25,{has_payment:true,payments:[{status:'pending',method:'transfer',amount:20}]})]});
 await test('Partially paid bills keep payment available and discounts locked',async page=>{await edit(page);assert.equal(await page.locator('#payDiscountValue').isDisabled(),true);assert.equal(await row(page).locator('input[type=number]').getAttribute('aria-label'),'ยอดชำระ');await transfer(page);assert.equal(Number((await page.evaluate(()=>window.testPayments[0].body.p_lines[0])).amount),80.25);},{bills:[bill(101,100.25,{paid:20,received:20,remaining:80.25,has_payment:true})]});
 await test('Ambiguous discount response preserves one request and freezes edited amount until retry',async page=>{
  await edit(page);await page.fill('#payDiscountValue','10');await page.click('#payDiscountApply');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ยังไม่ทราบผลส่วนลด'));
  assert.equal(await page.locator('#payCancel').isDisabled(),true);assert.equal(await page.locator('#payDiscountValue').isDisabled(),true);assert.equal(await page.locator('#payDiscountApply').isDisabled(),false);
  await page.click('#payDiscountApply');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('บันทึกส่วนลดแล้ว'));
  const calls=await page.evaluate(()=>window.testDiscounts);assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(await page.evaluate(()=>window.testBills[0].discount),10);
 },{discountFailure:'ambiguous'});
 await test('Stale discount rejection blocks payment until a real board reload',async page=>{
  await edit(page);await page.fill('#payDiscountValue','10');await page.click('#payDiscountApply');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ยังยืนยันยอดส่วนลดไม่ได้'));
  assert.equal(await page.locator('#paySubmit').isDisabled(),true);assert.equal(await page.locator('#payReload').isDisabled(),false);await page.click('#payReload');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('โหลดบิลล่าสุดแล้ว'));assert.equal(await page.locator('#payEditor').isVisible(),false);assert.equal(await page.evaluate(()=>window.testPayments.length),0);
 },{discountFailure:'stale'});
 await test('Selected bills receive one discount while unselected bill is unchanged',async page=>{
  await page.locator('input[data-bill-id="'+oid(101)+'"]').check();await page.locator('input[data-bill-id="'+oid(102)+'"]').check();await page.getByRole('button',{name:'รวมบิลที่เลือก / รับชำระ',exact:true}).click();
  await discount(page,'percent','10');assert.match(await page.locator('#payBillTotals').textContent(),/ยอดก่อนลด 150\.50.*ส่วนลดที่บันทึก 15\.05.*ยอดสุทธิ 135\.45/);await transfer(page);
  const x=await page.evaluate(()=>({d:window.testDiscounts[0],p:window.testPayments[0],b:window.testBills}));assert.deepEqual(x.d.p_order_ids,[oid(101),oid(102)]);assert.equal(x.b[2].discount,0);assert.equal(x.p.name,'wana_record_selected_table_payment');assert.deepEqual(x.p.body.p_plan.map(x=>x.order_id),[oid(101),oid(102)]);assert.equal(x.p.body.p_plan.reduce((n,x)=>n+x.lines.reduce((m,l)=>m+Math.round(Number(l.amount)*100),0),0),13545);assert.ok(x.p.body.p_plan.every(x=>x.expected_revision===x.lines[0].expected_revision));
 },{bills:[bill(101,100.25,{table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'}),bill(102,50.25,{table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'}),bill(103,70,{table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'})]});
 await test('One zero-net bill stays open until explicit close and creates no payment record',async page=>{
  await edit(page);await discount(page,'percent','100');assert.equal(await page.locator('#payZeroSubmit').isVisible(),true);assert.equal(await page.locator('#paySubmit').isVisible(),false);assert.equal(await page.evaluate(()=>window.testClosed.length),0);await page.click('#payZeroSubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ปิดบิลยอด 0.00 บาทแล้ว'));assert.deepEqual(await page.evaluate(()=>window.testClosed),[oid(101)]);assert.equal(await page.evaluate(()=>window.testPayments.length),0);
 });
 await test('Mixed zero and positive table plan includes every chosen bill and exact net money',async page=>{
  await page.getByRole('button',{name:'รวมบิล / รับชำระทั้งโต๊ะ',exact:true}).click();await transfer(page);const plan=await page.evaluate(()=>window.testPayments[0].body.p_plan);assert.equal(plan.length,2);assert.deepEqual(plan[0],{order_id:oid(101),lines:[],expected_revision:String(101).padStart(32,'0')});assert.equal(Number(plan[1].lines[0].amount),30);assert.equal(plan[1].expected_revision,plan[1].lines[0].expected_revision);
 },{bills:[bill(101,100,{discount:100,total:0,remaining:0,can_close:true,table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'}),bill(102,30,{table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'})]});
 await test('Grouped zero bills close atomically and ambiguous response retries the same batch',async page=>{
  await page.getByRole('button',{name:'ตรวจบิลยอด 0 บาท',exact:true}).click();await page.click('#payZeroSubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ยังไม่ทราบผลปิดบิล'));
  assert.equal(await page.locator('#payCancel').isDisabled(),true);assert.equal(await page.locator('#payZeroSubmit').isDisabled(),false);await page.click('#payZeroSubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ปิดบิลยอด 0.00 บาทแล้ว'));
  const requests=await page.evaluate(()=>window.testPayments);assert.equal(requests.length,2);assert.deepEqual(requests[0],requests[1]);assert.equal(requests[0].name,'wana_record_selected_table_payment');assert.ok(requests[0].body.p_plan.every(x=>x.lines.length===0));assert.equal(await page.evaluate(()=>window.testClosed.length),0);
 },{paymentFailure:'ambiguous',bills:[101,102].map(n=>bill(n,50,{discount:50,total:0,remaining:0,can_close:true,table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'}))});
 await test('Older paid bills at same table do not prevent current unpaid QR',async page=>{
  await page.getByRole('button',{name:'รวมบิล / รับชำระทั้งโต๊ะ',exact:true}).click();await row(page).locator('select').selectOption('transfer');await row(page).locator('.pp-button').click();assert.deepEqual(await page.evaluate(()=>window.testQr),[10025]);
 },{bills:[bill(101,100.25,{table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'}),bill(99,40,{status:'closed',paid:40,received:40,remaining:0,has_payment:true,table_id:table,table_name:'โต๊ะ 1',channel:'dine_in'})]});
 await test('Changed revision blocks QR and payment even when the total has not changed',async page=>{
  await edit(page);await row(page).locator('select').selectOption('transfer');await page.evaluate(()=>{window.testBills[0].revision='changed';});await row(page).locator('.pp-button').click();assert.equal(await page.evaluate(()=>window.testQr.length),0);assert.equal(await page.locator('#paySubmit').isDisabled(),true);assert.match(await page.locator('#payStatus').textContent(),/ยอดบิลเปลี่ยน/);
 });
 await test('Store list refresh preserves an active discount retry and its original request',async page=>{
  await edit(page);await page.fill('#payDiscountValue','10');await page.click('#payDiscountApply');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ยังไม่ทราบผลส่วนลด'));
  await page.evaluate(()=>window.testController.refreshStores([window.testPermission,{...window.testPermission,id:'00000000-0000-4000-8000-000000000099',name:'New store'}]));assert.equal(await page.locator('#payStore option').count(),2);assert.equal(await page.locator('#payCancel').isDisabled(),true);await page.click('#payDiscountApply');const rows=await page.evaluate(()=>window.testDiscounts);assert.deepEqual(rows[0],rows[1]);
 },{discountFailure:'ambiguous'});
 await test('A bill edit event clears displayed QR and blocks stale receipt of money',async page=>{
  await edit(page);await row(page).locator('select').selectOption('transfer');await row(page).locator('.pp-button').click();await page.evaluate(({store,id})=>window.dispatchEvent(new CustomEvent('wana:order-changed',{detail:{storeId:store,orderId:id}})),{store,id:oid(101)});assert.equal(await row(page).locator('.pp-code').isVisible(),false);assert.equal(await page.locator('#paySubmit').isDisabled(),true);assert.match(await page.locator('#payStatus').textContent(),/รายการในบิลเปลี่ยน/);
 });
 await test('Completed positive bills appear in history with no payment or discount action',async page=>{
  assert.match(await page.locator('#payBills').textContent(),/ไม่มีบิลค้างชำระ/);await page.click('#payHistoryTab');assert.match(await page.locator('#payBills').textContent(),/ยอดบิล 100\.25/);assert.equal(await page.getByRole('button',{name:'รับชำระ',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'ปิดบิล',exact:true}).count(),0);assert.equal(await page.locator('#payEditor').isVisible(),false);assert.equal(await page.getByRole('button',{name:'ดู / พิมพ์ใบลูกค้า',exact:true}).count(),1);assert.match(await page.locator('#payHistoryNote').textContent(),/บิลที่ปิดวันนี้/);
 },{bills:[bill(101,100.25,{status:'completed',paid:100.25,received:100.25,remaining:0,has_payment:true,can_discount:false,closed_at:'2027-01-01T15:00:00Z'})]});
 await test('Completed free bill appears in history and cannot be reopened, paid, or discounted',async page=>{
  await edit(page);await discount(page,'percent','100');await page.click('#payZeroSubmit');await page.waitForFunction(()=>document.getElementById('payStatus').textContent.startsWith('ปิดบิลยอด 0.00 บาทแล้ว'));assert.equal(await page.evaluate(()=>window.testBills[0].status),'completed');assert.match(await page.locator('#payBills').textContent(),/ยอดบิล 0\.00/);assert.equal(await page.getByRole('button',{name:'ตรวจบิลยอด 0 บาท',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'ปิดบิล',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'ดู / พิมพ์ใบลูกค้า',exact:true}).count(),1);assert.equal(await page.locator('#payEditor').isVisible(),false);await page.click('#payReceiveTab');assert.match(await page.locator('#payBills').textContent(),/ไม่มีบิลค้างชำระ/);assert.equal(await page.evaluate(()=>window.testPayments.length),0);
 });
 console.log(JSON.stringify({passed,failed,runtime:'JSDOM; synthetic RPC only'},null,2));if(failed)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
