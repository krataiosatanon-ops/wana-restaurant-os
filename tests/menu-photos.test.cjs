// Isolated menu-photo integration checks; no live API, storage, or payment calls.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ids={store:uuid(1),category:uuid(2),station:uuid(3),generated:uuid(4),uploaded:uuid(5),unsafe:uuid(6),photo:uuid(7),newPhoto:uuid(8)};
const prefix='https://krataiosatanon-ops.github.io/wana-restaurant-os/assets/menu/';
const atlas=prefix+'generated-20261227-02.png#tile=1-2';
const single=prefix+'wana-20261228-tuna-salad.png';
const uploaded='https://mmichtgmmtcntvashekb.supabase.co/storage/v1/object/public/wana-menu-images/'+ids.store+'/'+ids.photo+'.jpg';
const replacement=uploaded.replace(ids.photo,ids.newPhoto);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function settled(fn){for(let n=0;n<100;n++){if(fn())return;await tick();}throw Error('Fixture did not settle');}
async function fixture({write=true,generatedImage=atlas}={}){
 const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i,'');
 const dom=new JSDOM(html,{url:'https://krataiosatanon-ops.github.io/wana-restaurant-os/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,d=w.document;
 w.structuredClone=structuredClone;w.AbortSignal=AbortSignal;w.AbortController=AbortController;
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 w.confirm=()=>true;w.fetch=()=>{throw Error('Live network forbidden');};
 let blobId=0;const revocations=[];
 w.URL.createObjectURL=()=> 'blob:https://fixture.invalid/'+(++blobId);w.URL.revokeObjectURL=url=>revocations.push(url);
 w.Image=class {constructor(){this.naturalWidth=600;this.naturalHeight=600;}set src(value){this._src=value;queueMicrotask(()=>this.onload?.());}get src(){return this._src;}};
 w.HTMLCanvasElement.prototype.getContext=()=>({fillStyle:'',fillRect(){},drawImage(){}});
 w.HTMLCanvasElement.prototype.toBlob=function(callback,type){callback(new w.Blob(['fixture-photo'],{type}));};
 const db={menu_categories:[{id:ids.category,store_id:ids.store,name:'อาหาร',parent_id:null,station_id:ids.station,active:true,sort_order:0}],
  kitchen_stations:[{id:ids.station,store_id:ids.store,name:'ครัว',active:true}],menu_option_groups:[],menu_options:[],dining_tables:[],orders:[],
  menu_items:[['generated','ข้าวกะเพราหมูสับ',generatedImage],['uploaded','อาหารภาพของร้าน',uploaded],['unsafe','ภาพภายนอก','https://other.invalid/photo.jpg']].map(([key,name,image_url])=>({id:ids[key],store_id:ids.store,category_id:ids.category,station_id:ids.station,name,image_url,price:55,description:'รายละเอียดเดิม',active:true}))};
 const calls=[],uploads=[];
 const request=async(route,options={})=>{
  const url=new URL(route,'https://fixture.invalid'),table=url.pathname.split('/').pop(),method=options.method||'GET';
  assert.equal(options.token,'fixture-session');assert.ok(db[table],'Unexpected table '+table);
  calls.push({route,method,body:structuredClone(options.body)});
  const rows=db[table].filter(row=>[...url.searchParams].every(([key,value])=>!value.startsWith('eq.')||String(row[key])===value.slice(3)));
  if(method==='PATCH'){assert.equal(table,'menu_items');rows.forEach(row=>Object.assign(row,structuredClone(options.body)));return structuredClone(rows);}
  assert.equal(method,'GET');return structuredClone(rows);
 };
 for(const file of ['wana-menu-photos.js','wana-menu.js','wana-orders.js'])w.eval(fs.readFileSync(path.join(root,file),'utf8'));
 const menu=w.createWanaMenu({request,getToken:()=> 'fixture-session',uploadMenuPhoto:async(store,blob,token)=>{uploads.push({store,type:blob.type,token});return replacement;}});
 const pos=w.createWanaOrders({request,getToken:()=> 'fixture-session'});
 const allowed={id:ids.store,name:'WANA Fixture',read:true,write,orderRead:true,orderWrite:write,menuRead:true,tableRead:true,tableWrite:write};
 menu.open([allowed]);pos.open([allowed]);
 await settled(()=>d.getElementById('menuStatus').textContent==='เชื่อมข้อมูล Supabase แล้ว'&&d.getElementById('posStatus').textContent==='โหลดข้อมูลจริงแล้ว');
 const $=id=>d.getElementById(id);
 function edit(name){const card=[...$('menuList').querySelectorAll('article')].find(el=>el.querySelector('strong')?.textContent===name);assert.ok(card);[...card.querySelectorAll('button')].find(el=>el.textContent==='แก้ไข').click();}
 async function save(){ $('menuItemForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await settled(()=>$('menuStatus').textContent==='บันทึกข้อมูลจริงแล้ว');}
 return {w,d,$,dom,db,calls,uploads,revocations,errors,edit,save,menu,pos};
}
const checks=[];let passed=0;
function check(name,fn,options){checks.push({name,fn,options});}
check('strict photo URL allowlist rejects external, malformed and control-character inputs',async({w})=>{
 const p=w.WanaMenuPhotos.parse;
 assert.equal(p(uploaded).kind,'uploaded');assert.equal(p(atlas).kind,'generated');
 for(const name of ['steak','tuna-salad','pandan-toast','nutella-toast','thong-muan','pad-thai','pork-steak','salmon-rice','pork-belly','salmon-yum','ovaltine'])assert.deepEqual(JSON.parse(JSON.stringify(p(prefix+'wana-20261228-'+name+'.png'))),{kind:'generated',src:'./assets/menu/wana-20261228-'+name+'.png',single:true});
 for(const bad of [null,{},'',uploaded+'?x=1',uploaded+'\n',uploaded.replace('.jpg','.svg'),uploaded.replace(ids.store,'../secret'),
  atlas+'\n',atlas+'?x=1',atlas.replace('#tile=1-2','#tile=3-0'),atlas.replace('#tile=1-2','#tile=-1-0'),atlas.replace('#tile=1-2',''),
  atlas.replace('-02.png','-07.png'),atlas.replace('-02.png','-02.svg'),atlas.replace('https:','http:'),atlas.replace('github.io','github.io.evil.invalid'),
  atlas.replace('/assets/menu/','/other/'),atlas.replace('https://','https://user@'),single+'?x=1',single+'#tile=0-0',single+'\n',single.replace('.png','.jpg'),single.replace('.png','.svg'),
  single.replace('20261228','20261229'),single.replace('tuna-salad','other'),single.replace('https:','http:'),single.replace('github.io','github.io.evil.invalid'),single.replace('/assets/menu/','/other/'),single.replace('https://','https://user@'),
  'javascript:alert(1)','data:image/svg+xml,xx','//krataiosatanon-ops.github.io/anything'])assert.equal(p(bad),null,String(bad));
});
check('single generated photos retain the illustration label and lazy loading without atlas offsets',async({w})=>{
 for(const name of ['steak','tuna-salad','pandan-toast','nutella-toast','thong-muan','pad-thai','pork-steak','salmon-rice','pork-belly','salmon-yum','ovaltine']){
  const tile=w.WanaMenuPhotos.create(prefix+'wana-20261228-'+name+'.png','<b>เมนู</b>','wana-product-image');
  assert.equal(tile.className,'wana-product-image wana-generated-photo');assert.equal(tile.getAttribute('role'),'img');assert.equal(tile.getAttribute('aria-label'),'<b>เมนู</b> — ภาพประกอบ');
  const img=tile.querySelector('img.wana-photo-single');assert.ok(img);assert.equal(tile.querySelector('.wana-photo-atlas'),null);
  assert.equal(img.getAttribute('src'),'./assets/menu/wana-20261228-'+name+'.png');assert.equal(img.style.left,'');assert.equal(img.style.top,'');
  assert.equal(img.getAttribute('loading'),'lazy');assert.equal(img.getAttribute('decoding'),'async');assert.equal(img.getAttribute('aria-hidden'),'true');
  assert.equal(tile.querySelector('b'),null);assert.equal(tile.textContent,'ภาพประกอบ');img.dispatchEvent(new w.Event('error'));assert.equal(tile.hidden,true);
 }
});
check('single generated photos appear in menu, POS, and editor and can be replaced with a store photo',async f=>{
 assert.equal(f.$('menuList').querySelectorAll('.wana-photo-single').length,1);assert.equal(f.$('posMenu').querySelectorAll('.wana-photo-single').length,1);
 f.edit('ข้าวกะเพราหมูสับ');assert.equal(f.$('menuImagePreview').hidden,true);assert.equal(f.$('menuGeneratedPreview').hidden,false);assert.match(f.$('menuImageStatus').textContent,/ภาพประกอบ/);
 assert.equal(f.$('menuGeneratedPreview').querySelector('.wana-photo-single').getAttribute('src'),'./assets/menu/wana-20261228-tuna-salad.png');
 f.$('menuDescription').value='แก้คำอธิบาย';await f.save();assert.equal(f.db.menu_items.find(i=>i.id===ids.generated).image_url,single);assert.equal(f.uploads.length,0);
 f.edit('ข้าวกะเพราหมูสับ');const file=new f.w.File(['test-image'],'store-photo.png',{type:'image/png'});
 Object.defineProperty(f.$('menuImageFile'),'files',{configurable:true,value:[file]});f.$('menuImageFile').dispatchEvent(new f.w.Event('change'));
 await settled(()=>f.$('menuImageStatus').textContent.startsWith('พร้อมบันทึกรูปใหม่'));
 assert.equal(f.$('menuGeneratedPreview').hidden,true);await f.save();assert.equal(f.uploads.length,1);assert.equal(f.uploads[0].type,'image/jpeg');
 assert.equal(f.db.menu_items.find(i=>i.id===ids.generated).image_url,replacement);assert.equal(f.$('menuList').querySelectorAll('.wana-photo-single').length,0);
 f.$('posReload').click();await settled(()=>f.$('posStatus').textContent==='โหลดข้อมูลจริงแล้ว');assert.equal(f.$('posMenu').querySelectorAll('.wana-photo-single').length,0);
},{generatedImage:single});
check('nine tile positions use native lazy images with correct clipping coordinates and labels',async({w})=>{
 const SavedImage=w.Image;w.Image=function(){throw Error('Generated atlas must not create an eager Image probe');};
 for(let row=0;row<3;row++)for(let column=0;column<3;column++){
  const tile=w.WanaMenuPhotos.create(prefix+'generated-20261227-01.jpg#tile='+row+'-'+column,'<b>เมนู</b>','wana-product-image');
  assert.equal(tile.tagName,'SPAN');assert.equal(tile.getAttribute('role'),'img');assert.equal(tile.getAttribute('aria-label'),'<b>เมนู</b> — ภาพประกอบ');
  const img=tile.querySelector('img.wana-photo-atlas');assert.ok(img);assert.equal(img.getAttribute('loading'),'lazy');assert.equal(img.getAttribute('decoding'),'async');
  assert.equal(img.style.left,(-column*100)+'%');assert.equal(img.style.top,(-row*100)+'%');assert.equal(img.getAttribute('src'),'./assets/menu/generated-20261227-01.jpg');
  assert.equal(img.alt,'');assert.equal(img.getAttribute('aria-hidden'),'true');assert.equal(tile.style.backgroundImage,'');
  assert.equal(tile.querySelector('b'),null);assert.equal(tile.textContent,'ภาพประกอบ');
  img.dispatchEvent(new w.Event('error'));assert.equal(tile.hidden,true,'Missing atlas hides its wrapper');
 }
 w.Image=SavedImage;
});
check('generated and store photos appear in menu, POS, and their correct editor previews',async f=>{
 assert.equal(f.$('menuList').querySelectorAll('.wana-generated-photo').length,1);assert.equal(f.$('posMenu').querySelectorAll('.wana-generated-photo').length,1);
 assert.equal(f.$('menuList').querySelector('img[alt="อาหารภาพของร้าน"]').src,uploaded);
 assert.equal(f.$('posMenu').querySelector('img[alt="อาหารภาพของร้าน"]').src,uploaded);
 f.edit('ข้าวกะเพราหมูสับ');assert.equal(f.$('menuImagePreview').hidden,true);assert.equal(f.$('menuGeneratedPreview').hidden,false);assert.match(f.$('menuImageStatus').textContent,/ภาพประกอบ/);
 f.edit('อาหารภาพของร้าน');assert.equal(f.$('menuImagePreview').src,uploaded);assert.equal(f.$('menuGeneratedPreview').hidden,true);
 f.edit('ภาพภายนอก');assert.equal(f.$('menuImagePreview').hidden,true);assert.equal(f.$('menuGeneratedPreview').hidden,true);
 assert.equal(f.calls.filter(c=>c.method!=='GET').length,0);
});
check('saving another field preserves the generated image reference and food price',async f=>{
 f.edit('ข้าวกะเพราหมูสับ');f.$('menuDescription').value='แก้คำอธิบาย';await f.save();
 const saved=f.db.menu_items.find(i=>i.id===ids.generated);assert.equal(saved.image_url,atlas);assert.equal(saved.price,55);assert.equal(saved.description,'แก้คำอธิบาย');assert.equal(f.uploads.length,0);
});
check('removing a generated photo persists null without an automatic fallback',async f=>{
 f.edit('ข้าวกะเพราหมูสับ');f.$('menuImageRemove').click();assert.equal(f.$('menuGeneratedPreview').hidden,true);await f.save();
 assert.equal(f.db.menu_items.find(i=>i.id===ids.generated).image_url,null);assert.equal(f.$('menuList').querySelectorAll('.wana-generated-photo').length,0);
 f.$('posReload').click();await settled(()=>f.$('posStatus').textContent==='โหลดข้อมูลจริงแล้ว');assert.equal(f.$('posMenu').querySelectorAll('.wana-generated-photo').length,0);
 f.edit('ข้าวกะเพราหมูสับ');assert.equal(f.$('menuImageRemove').hidden,true);
});
check('uploading a store photo replaces the generated tile and keeps the existing upload flow',async f=>{
 f.edit('ข้าวกะเพราหมูสับ');const file=new f.w.File(['test-image'],'store-photo.png',{type:'image/png'});
 Object.defineProperty(f.$('menuImageFile'),'files',{configurable:true,value:[file]});f.$('menuImageFile').dispatchEvent(new f.w.Event('change'));
 await settled(()=>f.$('menuImageStatus').textContent.startsWith('พร้อมบันทึกรูปใหม่'));
 assert.equal(f.$('menuGeneratedPreview').hidden,true);assert.equal(f.$('menuImagePreview').hidden,false);assert.ok(f.$('menuImagePreview').src.startsWith('blob:'));
 await f.save();assert.equal(f.uploads.length,1);assert.equal(f.uploads[0].store,ids.store);assert.equal(f.uploads[0].type,'image/jpeg');
 assert.equal(f.db.menu_items.find(i=>i.id===ids.generated).image_url,replacement);assert.equal(f.$('menuList').querySelectorAll('.wana-generated-photo').length,0);
 assert.ok(f.revocations.length>=2);f.edit('ข้าวกะเพราหมูสับ');assert.equal(f.$('menuImagePreview').src,replacement);
});
check('cancelling photo removal leaves the saved image intact',async f=>{
 f.edit('ข้าวกะเพราหมูสับ');f.$('menuImageRemove').click();f.$('menuCancel').click();
 assert.equal(f.calls.filter(c=>c.method!=='GET').length,0);assert.equal(f.db.menu_items.find(i=>i.id===ids.generated).image_url,atlas);
 f.edit('ข้าวกะเพราหมูสับ');assert.equal(f.$('menuGeneratedPreview').hidden,false);
});
check('read-only users can see generated photos without gaining edit actions',async f=>{
 assert.equal(f.$('menuList').querySelectorAll('.wana-generated-photo').length,1);assert.equal(f.$('menuList').querySelectorAll('button').length,0);
 assert.equal(f.$('menuItemForm').hidden,true);assert.equal(f.calls.filter(c=>c.method!=='GET').length,0);
},{write:false});
(async()=>{for(const {name,fn,options} of checks){let f;try{f=await fixture(options);await fn(f);assert.deepEqual(f.errors,[]);passed++;console.log('PASS '+name);}catch(e){console.error('FAIL '+name+'\n'+e.stack);process.exitCode=1;}finally{f?.dom.window.close();}}console.log(passed+'/'+checks.length+' menu-photo checks passed');})().catch(e=>{console.error(e);process.exitCode=1;});
