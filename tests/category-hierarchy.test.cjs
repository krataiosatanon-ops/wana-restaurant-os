// Run after npm install --prefix tests: node tests/category-hierarchy.test.cjs
// Isolated DOM integration tests: all database calls use an in-memory adapter.
// The browser has no live application session and all network requests are intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createDomBrowser } = require('./dom-harness.cjs');
const root = path.resolve(__dirname, '..');
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const id = {
  store:uuid(1), kitchen:uuid(10), bar:uuid(11), pizzaStation:uuid(12), closedStation:uuid(13),
  food:uuid(20), drinks:uuid(21), sweets:uuid(22), closedRoot:uuid(23), testRoot:uuid(24),
  noodle:uuid(30), pizza:uuid(31), coffee:uuid(32), tea:uuid(33), bingsu:uuid(34),
  closedChild:uuid(35), childOfClosed:uuid(36), noStation:uuid(37),
  itemFood:uuid(40),itemNoodle:uuid(41),itemPizza:uuid(42),itemCoffee:uuid(43),itemTea:uuid(44),
  itemBingsu:uuid(45),itemClosed:uuid(46),itemParentClosed:uuid(47),itemNoStation:uuid(48),itemTest:uuid(49),
  table:uuid(50), photo:uuid(60)
};
const photoUrl = `https://mmichtgmmtcntvashekb.supabase.co/storage/v1/object/public/wana-menu-images/${id.store}/${id.photo}.jpg`;
const cat = (key,name,parent,station,sort,active=true) => ({id:id[key],store_id:id.store,name,parent_id:parent?id[parent]:null,station_id:station?id[station]:null,sort_order:sort,active});
const item = (key,name,category,station=null,photo=null) => ({id:id[key],store_id:id.store,name,category_id:id[category],station_id:station?id[station]:null,price:50,active:true,description:'รายละเอียดเดิม',image_url:photo});
function seed() {
  return {
    menu_categories:[
      cat('food','อาหาร',null,'kitchen',30),cat('pizza','พิซซ่า','food','pizzaStation',20),
      cat('drinks','เครื่องดื่ม',null,null,10),cat('tea','ชา','drinks','bar',20),
      cat('sweets','ของหวาน',null,null,20),cat('coffee','กาแฟ','drinks','bar',10),
      cat('noodle','อาหารเส้น','food','kitchen',10),cat('bingsu','บิงซู','sweets','closedStation',10),
      cat('closedRoot','หมวดปิด',null,'kitchen',40,false),cat('childOfClosed','ลูกหมวดปิด','closedRoot','kitchen',0),
      cat('closedChild','หมวดย่อยปิด','food','kitchen',30,false),cat('noStation','ยังไม่มีครัว','sweets',null,20),
      cat('testRoot','[ทดสอบ] สินค้าทดสอบระบบ',null,'kitchen',999,false)
    ],
    menu_items:[
      item('itemFood','ข้าวกล่องหลัก','food'),item('itemNoodle','ผัดซีอิ๊ว','noodle'),
      item('itemPizza','พิซซ่าชีส','pizza'),item('itemCoffee','อเมริกาโน่','coffee',null,photoUrl),
      item('itemTea','ชาไทย','tea'),item('itemBingsu','บิงซูบาร์','bingsu','bar'),
      item('itemClosed','อาหารหมวดย่อยปิด','closedChild'),item('itemParentClosed','อาหารแม่ปิด','childOfClosed'),
      item('itemNoStation','อาหารไม่มีครัว','noStation'),item('itemTest','[ทดสอบ] เมนู','testRoot')
    ],
    kitchen_stations:[
      {id:id.kitchen,store_id:id.store,name:'ครัวอาหาร',active:true},
      {id:id.bar,store_id:id.store,name:'บาร์น้ำ',active:true},
      {id:id.pizzaStation,store_id:id.store,name:'ครัวพิซซ่า',active:true},
      {id:id.closedStation,store_id:id.store,name:'ครัวปิด',active:false}
    ],
    dining_tables:[{id:id.table,store_id:id.store,name:'โต๊ะ 1',seats:4,active:true}],
    orders:[],menu_option_groups:[],menu_options:[]
  };
}
let browser;
const failures=[];
let passed=0;
async function fixture({write=true,view='menu',navigation=false}={}) {
  const context=await browser.newContext({viewport:{width:834,height:1194}});
  const page=await context.newPage();
  page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    if(route.request().resourceType()==='image')return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jpJkAAAAASUVORK5CYII=','base64')});
    return route.abort();
  });
  let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  html=html.replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,'');
  await page.setContent(html);
  await page.evaluate(({db,ids,write,view})=>{
    window.testDb=db;window.testIds=ids;window.testCalls=[];window.testMenuEvents=0;window.testSequence=70;
    window.testToken='test-session';
    window.addEventListener('wana:menu-changed',()=>window.testMenuEvents++);
    window.confirm=()=>true;
    window.testRequest=async(path,options={})=>{
      const url=new URL(path,'https://fixture.invalid');
      const table=url.pathname.split('/').pop();
      if(url.pathname.includes('/rpc/'))throw Error('Tests must not create an order');
      const method=options.method||'GET';
      window.testCalls.push({path,method,body:structuredClone(options.body),token:options.token});
      if(options.token!=='test-session')throw Error('Missing synthetic session');
      if(!Object.hasOwn(window.testDb,table))throw Error('Unexpected table '+table);
      const matches=row=>Array.from(url.searchParams.entries()).every(([k,v])=>!v.startsWith('eq.')||String(row[k])===v.slice(3));
      let rows=window.testDb[table].filter(matches);
      if(method==='POST'){
        const next={id:'00000000-0000-4000-8000-'+String(++window.testSequence).padStart(12,'0'),active:true,parent_id:null,station_id:null,sort_order:0,...structuredClone(options.body)};
        window.testDb[table].push(next);return [structuredClone(next)];
      }
      if(method==='PATCH'){
        rows.forEach(row=>Object.assign(row,structuredClone(options.body)));return structuredClone(rows);
      }
      if(method!=='GET')throw Error('Unexpected mutation '+method);
      const sort=url.searchParams.get('order');
      if(sort)rows.sort((a,b)=>{for(const term of sort.split(',')){const [field,dir]=term.split('.');const av=a[field]??'',bv=b[field]??'';const n=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),'th');if(n)return dir==='desc'?-n:n;}return 0;});
      const columns=url.searchParams.get('select');
      if(columns&&columns!=='*')rows=rows.map(row=>Object.fromEntries(columns.split(',').map(c=>[c,row[c]])));
      return structuredClone(rows);
    };
    document.getElementById('login').hidden=true;
    document.getElementById('dashboard').hidden=false;
    document.getElementById('dashboard').dataset.view=view;
    window.testPermission={id:ids.store,name:'WANA Fixture',read:true,write,tableRead:true,tableWrite:write,orderRead:true,orderWrite:write,menuRead:true};
  },{db:seed(),ids:id,write,view});
  for(const filename of ['wana-options.js','wana-menu-photos.js','wana-menu.js','wana-orders.js'])await page.addScriptTag({content:fs.readFileSync(path.join(root,filename),'utf8')});
  await page.evaluate(()=>{
    window.testMenu=window.createWanaMenu({request:window.testRequest,getToken:()=>window.testToken,uploadMenuPhoto:async()=>{throw Error('No photo uploads in category tests');}});
    window.testPos=window.createWanaOrders({request:window.testRequest,getToken:()=>window.testToken});
    window.testMenu.open([window.testPermission]);window.testPos.open([window.testPermission]);
  });
  await page.waitForFunction(()=>document.getElementById('menuStatus').textContent==='เชื่อมข้อมูล Supabase แล้ว'&&document.getElementById('posStatus').textContent==='โหลดข้อมูลจริงแล้ว');
  if(navigation){
    await page.addScriptTag({content:fs.readFileSync(path.join(root,'wana-navigation.js'),'utf8')});
    await page.evaluate(view=>document.querySelector('#wanaNav button[data-view="'+view+'"]').click(),view);
  }
  return {page,context,errors};
}
async function check(name,fn,opts) {
  if(process.env.WANA_TEST_FILTER&&!new RegExp(process.env.WANA_TEST_FILTER).test(name))return;
  let f;
  try{f=await fixture(opts);await fn(f.page);assert.deepEqual(f.errors,[],'No application JavaScript errors');passed++;console.log('PASS '+name);}
  catch(e){failures.push({name,error:e.stack});console.error('FAIL '+name+'\n'+e.stack);}
  finally{if(f)await f.context.close();}
}
async function select(page,id,value){await page.selectOption('#'+id,value);}
async function names(page,selector){return page.locator(selector).allTextContents();}
async function waitSaved(page){await page.waitForFunction(()=>document.getElementById('menuStatus').textContent==='บันทึกข้อมูลจริงแล้ว');}
async function editMenuItem(page,name){await page.locator('#menuList article').filter({has:page.locator('strong',{hasText:name})}).getByRole('button',{name:'แก้ไข',exact:true}).click();}
async function main(){
  browser=createDomBrowser();
  try{
    await check('POS filters roots, children, direct-root items and search',async page=>{
      await select(page,'posCategory',id.food);
      assert.deepEqual((await names(page,'#posMenu .wana-product-name')).map(s=>s.split(' · ')[0]).sort(),['ข้าวกล่องหลัก','ผัดซีอิ๊ว','พิซซ่าชีส'].sort());
      await select(page,'posSubcategory',id.pizza);
      assert.deepEqual((await names(page,'#posMenu .wana-product-name')).map(s=>s.split(' · ')[0]),['พิซซ่าชีส']);
      await select(page,'posCategory',id.drinks);
      assert.equal(await page.inputValue('#posSubcategory'),'');
      assert.equal((await names(page,'#posMenu .wana-product-name')).length,2);
      await page.fill('#posSearch','อเมริ');
      assert.deepEqual((await names(page,'#posMenu .wana-product-name')).map(s=>s.split(' · ')[0]),['อเมริกาโน่']);
    },{view:'sale'});
    await check('POS excludes inactive hierarchy and honors item station override',async page=>{
      const shown=(await names(page,'#posMenu .wana-product-name')).map(s=>s.split(' · ')[0]);
      assert.ok(shown.includes('บิงซูบาร์'),'Item override routes to active bar despite inactive category station');
      for(const hidden of ['อาหารหมวดย่อยปิด','อาหารแม่ปิด','อาหารไม่มีครัว','[ทดสอบ] เมนู'])assert.ok(!shown.includes(hidden),hidden+' excluded');
      assert.equal(await page.locator('#posMenu img[alt="อเมริกาโน่"]').getAttribute('src'),photoUrl);
      const roots=await page.locator('#posCategory option').evaluateAll(options=>options.map(o=>o.value).filter(Boolean));
      assert.deepEqual(roots,[id.drinks,id.sweets,id.food]);
      await select(page,'posCategory',id.food);
      const subs=await page.locator('#posSubcategory option').evaluateAll(options=>options.map(o=>o.value).filter(Boolean));
      assert.deepEqual(subs,[id.noodle,id.pizza]);
    },{view:'sale'});
    await check('POS cart keeps unavailable line removable and blocks submission after reload',async page=>{
      await page.getByRole('button',{name:'เพิ่ม ผัดซีอิ๊ว หนึ่งรายการ',exact:true}).click();
      assert.match(await page.locator('#posCart').textContent(),/ผัดซีอิ๊ว/);
      await page.evaluate(id=>{window.testDb.menu_categories.find(c=>c.id===id).active=false;},id.food);
      await page.click('#posReload');
      await page.waitForFunction(()=>document.getElementById('posStatus').textContent==='โหลดข้อมูลจริงแล้ว');
      assert.equal(await page.locator('#posSubmit').isDisabled(),true);
      assert.equal(await page.locator('#posCart .wana-cart-unavailable').count(),1);
      await page.locator('#posCart').getByRole('button',{name:'นำออก',exact:true}).click();
      assert.equal(await page.locator('#posCart .wana-cart-line').count(),0);
      assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.path.includes('/rpc/')).length),0);
    },{view:'sale'});
    await check('Navigation renders main and subcategory button rows without losing cart',async page=>{
      await page.locator('.wana-category-list').first().getByRole('button',{name:'อาหาร',exact:true}).click();
      await page.locator('.wana-subcategory-list').getByRole('button',{name:'พิซซ่า',exact:true}).click();
      assert.equal(await page.inputValue('#posCategory'),id.food);
      assert.equal(await page.inputValue('#posSubcategory'),id.pizza);
      assert.equal(await page.locator('#posMenu .wana-pos-product').count(),1);
      await page.getByRole('button',{name:'เพิ่ม พิซซ่าชีส หนึ่งรายการ',exact:true}).click();
      assert.match(await page.locator('#posTotal').textContent(),/50\.00/);
    },{view:'sale',navigation:true});
    await check('Menu list main and child filters reset correctly',async page=>{
      await select(page,'menuFilter',id.food);
      const food=await names(page,'#menuList article strong');
      assert.ok(food.includes('ข้าวกล่องหลัก')&&food.includes('ผัดซีอิ๊ว')&&food.includes('พิซซ่าชีส'));
      await select(page,'menuSubFilter',id.pizza);
      assert.deepEqual(await names(page,'#menuList article strong'),['พิซซ่าชีส']);
      await select(page,'menuFilter',id.drinks);
      assert.equal(await page.inputValue('#menuSubFilter'),'');
      assert.deepEqual((await names(page,'#menuList article strong')).sort(),['อเมริกาโน่','ชาไทย'].sort());
    });
    await check('Item edits preserve existing category and photo',async page=>{
      await editMenuItem(page,'อเมริกาโน่');
      assert.equal(await page.inputValue('#menuMainCategory'),id.drinks);
      assert.equal(await page.inputValue('#menuSubcategory'),id.coffee);
      assert.equal(await page.locator('#menuImagePreview').getAttribute('src'),photoUrl);
      await page.fill('#menuDescription','รายละเอียดใหม่');
      await page.click('#menuSave');await waitSaved(page);
      const write=await page.evaluate(()=>window.testCalls.find(c=>c.method==='PATCH'));
      assert.ok(write.path.includes(id.itemCoffee));
      assert.equal(write.body.category_id,id.coffee);assert.equal(write.body.image_url,photoUrl);
      assert.equal(write.body.station_id,null);
      assert.equal(await page.evaluate(()=>window.testMenuEvents),1);
    });
    await check('Changing item main clears stale child and persists selected child and station override',async page=>{
      await editMenuItem(page,'อเมริกาโน่');
      await select(page,'menuMainCategory',id.food);
      assert.equal(await page.inputValue('#menuSubcategory'),'');
      await select(page,'menuSubcategory',id.noodle);
      await select(page,'menuItemStation',id.bar);
      await page.click('#menuSave');await waitSaved(page);
      const write=await page.evaluate(()=>window.testCalls.find(c=>c.method==='PATCH'));
      assert.equal(write.body.category_id,id.noodle);assert.equal(write.body.station_id,id.bar);assert.equal(write.body.image_url,photoUrl);
    });
    await check('Inactive assigned hierarchy and station override survive unrelated item edit',async page=>{
      await page.evaluate(({item,station})=>{window.testDb.menu_items.find(i=>i.id===item).station_id=station;},{item:id.itemParentClosed,station:id.closedStation});
      await page.click('#menuReload');
      await page.waitForFunction(()=>document.getElementById('menuStatus').textContent==='เชื่อมข้อมูล Supabase แล้ว');
      await editMenuItem(page,'อาหารแม่ปิด');
      assert.equal(await page.inputValue('#menuMainCategory'),id.closedRoot);
      assert.equal(await page.inputValue('#menuSubcategory'),id.childOfClosed);
      assert.equal(await page.inputValue('#menuItemStation'),id.closedStation);
      await page.fill('#menuDescription','แก้รายละเอียดอย่างเดียว');
      await page.click('#menuSave');await waitSaved(page);
      const write=await page.evaluate(()=>window.testCalls.find(c=>c.method==='PATCH'));
      assert.equal(write.body.category_id,id.childOfClosed);assert.equal(write.body.station_id,id.closedStation);
    });
    await check('New main category may be a grouping with no production station',async page=>{
      await page.fill('#menuCategoryName','หมวดหลักใหม่');
      await select(page,'menuCategoryParent','');await select(page,'menuStation','');
      await page.fill('#menuCategorySort','5');
      await page.click('#menuCategorySave');await waitSaved(page);
      const write=await page.evaluate(()=>window.testCalls.find(c=>c.method==='POST'));
      assert.equal(write.body.parent_id,null);assert.equal(write.body.station_id,null);assert.equal(write.body.sort_order,5);
    });
    await check('New subcategory persists parent, station, and sort',async page=>{
      await page.fill('#menuCategoryName','ของทอด');
      await select(page,'menuCategoryParent',id.food);await select(page,'menuStation',id.kitchen);
      await page.fill('#menuCategorySort','15');
      await page.click('#menuCategorySave');await waitSaved(page);
      const write=await page.evaluate(()=>window.testCalls.find(c=>c.method==='POST'));
      assert.equal(write.body.parent_id,id.food);assert.equal(write.body.station_id,id.kitchen);assert.equal(write.body.sort_order,15);
    });
    await check('Duplicate category name allowed under a different parent but blocked among siblings',async page=>{
      await page.fill('#menuCategoryName','กาแฟ');
      await select(page,'menuCategoryParent',id.drinks);
      await page.click('#menuCategorySave');
      assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method!=='GET').length),0);
      await select(page,'menuCategoryParent',id.food);
      await page.click('#menuCategorySave');await waitSaved(page);
      assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method==='POST').length),1);
    });
    await check('Category rename preserves category ID, item associations, parent and kitchen',async page=>{
      await page.getByRole('button',{name:'แก้ไขหมวด กาแฟ',exact:true}).click();
      await page.fill('#menuCategoryName','กาแฟสด');await page.click('#menuCategorySave');await waitSaved(page);
      const write=await page.evaluate(()=>window.testCalls.find(c=>c.method==='PATCH'));
      assert.ok(write.path.includes(id.coffee));assert.equal(write.body.parent_id,id.drinks);assert.equal(write.body.station_id,id.bar);
      assert.equal(await page.evaluate(id=>window.testDb.menu_items.find(i=>i.id===id.itemCoffee).category_id,id),id.coffee);
    });
    await check('Main category with children cannot become a child',async page=>{
      await page.getByRole('button',{name:'แก้ไขหมวด อาหาร',exact:true}).click();
      assert.equal(await page.locator('#menuCategoryParent').isDisabled(),true);
      await page.evaluate(parent=>{document.getElementById('menuCategoryParent').value=parent;document.getElementById('menuCategoryForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));},id.drinks);
      assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method!=='GET').length),0);
      assert.match(await page.locator('#menuStatus').textContent(),/มีหมวดย่อย/);
    });
    await check('Read-only menu user cannot write even when a hidden form is dispatched',async page=>{
      assert.equal(await page.locator('#menuItemForm').isVisible(),false);
      assert.equal(await page.locator('#menuMasterForms').isVisible(),false);
      await page.evaluate(({food,station})=>{
        document.getElementById('menuCategoryName').value='Unauthorized';
        document.getElementById('menuCategoryParent').value=food;
        document.getElementById('menuStation').value=station;
        document.getElementById('menuCategoryForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
      },{food:id.food,station:id.kitchen});
      assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method!=='GET').length),0);
    },{write:false});
  }finally{await browser.close();}
  console.log(JSON.stringify({passed,failed:failures.length,network:'intercepted; no live application/API access'},null,2));
  if(failures.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
