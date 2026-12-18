const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const store=new Map(), status={textContent:''}, alerts=[];
const elements=new Map();const element=id=>{if(!elements.has(id))elements.set(id,{value:id==='staffName'?'Tester':id==='cashReceived'?'500':'',checked:false,textContent:'',innerHTML:'',showModal(){},close(){}});return elements.get(id)};
const context=vm.createContext({URLSearchParams,URL,location:{search:''},Intl,Date,structuredClone,console,nav:{innerHTML:''},app:{innerHTML:''},document:{documentElement:{dataset:{}},getElementById:element},alert:m=>alerts.push(m),confirm:()=>true,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
const run=s=>vm.runInContext(s,context);
run(code);
assert.equal(run('pages.length'),7);
assert.match(context.app.innerHTML,/ประเภทออเดอร์/);
assert.equal(run('availableSlots().length'),0);
run('settings.enabled=true');
assert.equal(run("availableSlots(new Date('2026-12-19T03:00:00Z')).length"),2);
assert.equal(run("availableSlots(new Date('2026-12-19T06:00:00Z')).length"),1);
assert.equal(run("availableSlots(new Date('2026-12-19T11:00:00Z')).length"),0);
assert.equal(run("bangkokNow(new Date('2026-12-18T18:00:00Z')).weekday"),6);
run('settings.days=[0]');
assert.equal(run("availableSlots(new Date('2026-12-19T03:00:00Z')).length"),0);
assert.match(run("validateSettings({enabled:true,days:[],slots:[]})"),/เลือกวัน/);
assert.match(run("validateSettings({enabled:true,days:[6],slots:[{start:'11:00',end:'13:00'},{start:'12:00',end:'14:00'}]})"),/ซ้อนกัน/);
assert.match(run("validateSettings({enabled:true,days:[6],slots:[{start:'23:00',end:'01:00'}]})"),/เวลาเริ่ม/);
assert.equal(run("validateSettings({enabled:true,days:[6],slots:[{start:'11:00',end:'13:00'},{start:'13:00',end:'14:00'}]})"),'');
// Freeze Thailand business time for order validation.
run("bangkokNow=()=>({day:'2026-12-19',weekday:6,time:'10:00'});settings=structuredClone(defaultSettings);settings.enabled=true;fulfillmentType='delivery';cart={0:1,5:1};customerDraft={name:'<img src=x onerror=alert(1)>',phone:'0812345678',address:'ที่อยู่ทดสอบ',note:'ไม่เผ็ด',slot:'11:00–13:00'};send(true)");
assert.equal(run('orders.length'),1);assert.equal(run('orders[0].held'),true);
assert.match(context.app.innerHTML,/ที่อยู่ทดสอบ/);assert.doesNotMatch(context.app.innerHTML,/<img/);
run('go(2)');assert.doesNotMatch(context.app.innerHTML,/<section class="panel ticket">/);
run('pay(orders[0].id,"เงินสด");confirmPayment();release(orders[0].id)');
assert.equal((context.app.innerHTML.match(/<section class="panel ticket">/g)||[]).length,2);
assert.match(context.app.innerHTML,/ไม่เผ็ด/);
assert.equal(run('orders[0].items[0].station'),'ครัวอาหาร');assert.equal(run('orders[0].items[1].station'),'บาร์น้ำ');
run('advanceDelivery(orders[0].id)');assert.equal(run('orders[0].fulfillment.status'),'waiting');
run('advance(orders[0].id,0);advance(orders[0].id,0);advance(orders[0].id,1);advance(orders[0].id,1);advanceDelivery(orders[0].id)');
assert.equal(run('orders[0].fulfillment.status'),'out');assert.equal(run('orders[0].items.every(i=>i.status===3)'),true);
run('advanceDelivery(orders[0].id)');assert.equal(JSON.parse(store.get('wana-demo-v1'))[0].fulfillment.status,'delivered');
run('orders[0].paid=false;orders[0].items[0].status=0;go(1)');assert.doesNotMatch(context.app.innerHTML,/มีออเดอร์/);
// Recheck closed slots at submit, leaving cart intact.
run("bangkokNow=()=>({day:'2026-12-19',weekday:6,time:'13:00'});cart={0:1};customerDraft={name:'ทดสอบ',phone:'0812345678',address:'ทดสอบ',note:'',slot:'11:00–13:00'};send()");
assert.equal(run('orders.length'),1);assert.equal(run('cart[0]'),1);assert.match(alerts.at(-1),/ปิดรับแล้ว/);
// A failed storage write cannot drop cart, advance food, or mark payment.
run("localStorage.setItem=()=>{throw Error('Quota')};fulfillmentType='dinein';send()");
assert.equal(run('orders.length'),1);assert.equal(run('cart[0]'),1);
run('pay(orders[0].id,"เงินสด");confirmPayment()');assert.equal(run('orders[0].paid'),false);
run('advance(orders[0].id,0)');assert.equal(run('orders[0].items[0].status'),0);
// Legacy orders remain routable and all pages render without exceptions.
run("orders=[{id:1,table:0,items:[{name:'ชาไทย',price:45,qty:1,status:0}],paid:false}]");
assert.equal(run('itemStation(orders[0].items[0])'),'บาร์น้ำ');
for(let i=0;i<7;i++)run(`go(${i})`);
// New payment validation: underpayment, staff identity, transfer checkbox and repeat confirmation.
run("localStorage.setItem=(k,v)=>{};pay(1,'เงินสด')");element('cashReceived').value='1';run('confirmPayment()');assert.equal(run('orders[0].paid'),false);
element('cashReceived').value='100';element('staffName').value='';run('confirmPayment()');assert.equal(run('orders[0].paid'),false);
element('staffName').value='Test staff';run('confirmPayment()');assert.equal(run('orders[0].change'),55);assert.equal(run('orders[0].confirmedBy'),'Test staff');
run("orders[0].paid=false;pay(1,'PromptPay');confirmPayment()");assert.equal(run('orders[0].paid'),false);
element('transferChecked').checked=true;run('confirmPayment()');assert.equal(run('orders[0].paid'),true);assert.equal(run('orders[0].cashReceived'),null);
run('confirmPayment()');assert.equal(run('orders.length'),1);
console.log('PASS: regression and payment assertions — time boundaries, days, settings, prepayment, kitchens, delivery, escaping, persistence rollback, legacy data and all page renders.');
