const {JSDOM,VirtualConsole}=require('jsdom');
const clone=value=>value===undefined?undefined:structuredClone(value);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function createDomBrowser(){
 return {async newContext({viewport={width:834,height:1194}}={}){
  let dom,page;const errors=[];
  const context={async newPage(){
   const listener={};
   const query=(resolver,selector)=>Array.from(resolver()).flatMap(el=>Array.from(el.querySelectorAll(selector)));
   function locator(resolver){
    const one=()=>{const rows=resolver();if(rows.length!==1)throw Error('Expected one element; got '+rows.length);return rows[0];};
    const loc={_resolve:resolver,
     locator(selector,options={}){return filtered(()=>query(resolver,selector),options);},
     getByRole(role,options={}){return roleLocator(resolver,role,options);},
     filter(options={}){return filtered(resolver,options);},first(){return locator(()=>resolver().slice(0,1));},nth(index){return locator(()=>resolver().slice(index,index+1));},
     async allTextContents(){return resolver().map(x=>x.textContent);},async evaluateAll(fn,arg){return clone(fn(resolver(),arg));},
     async count(){return resolver().length;},async textContent(){return one().textContent;},async getAttribute(name){return one().getAttribute(name);},
     async isDisabled(){return !!one().disabled;},async isVisible(){const node=one();for(let el=node;el&&el.nodeType===1;el=el.parentElement){if(el.hidden||dom.window.getComputedStyle(el).display==='none')return false;}return true;},
     async click(){const el=one();if(el.disabled)throw Error('Cannot click disabled element '+el.id);el.click();await tick();},
     async fill(value){const el=one();el.value=value;el.dispatchEvent(new dom.window.Event('input',{bubbles:true}));await tick();},
     async selectOption(value){const el=one();el.value=value;if(el.value!==value)throw Error('Option not found '+value+' in '+el.id);el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await tick();},
     async check(){const el=one();if(!el.checked)el.click();await tick();},async uncheck(){const el=one();if(el.checked)el.click();await tick();}
    };return loc;
   }
   function filtered(resolver,{has,hasText}={}){return locator(()=>resolver().filter(el=>(!has||has._resolve().some(child=>el.contains(child)))&&(!hasText||el.textContent.includes(hasText))));}
   function roleLocator(resolver,role,{name,exact=false}={}){
    const selector=role==='button'?'button,input[type=button],input[type=submit]':role==='dialog'?'dialog,[role=dialog]':'[role="'+role+'"]';
    return locator(()=>query(resolver,selector).filter(el=>{const label=(el.getAttribute('aria-label')||el.textContent||el.value||'').trim();return name===undefined||name instanceof RegExp?name===undefined||name.test(label):exact?label===name:label.includes(name);}));
   }
   page={
    setDefaultTimeout(){},setDefaultNavigationTimeout(){},on(event,fn){listener[event]=fn;},async route(){},
    async setContent(html){
     const vc=new VirtualConsole();vc.on('jsdomError',e=>{errors.push(e.message);listener.pageerror?.(e);});
     dom=new JSDOM(html,{url:'https://fixture.invalid/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
     const w=dom.window;w.structuredClone=structuredClone;w.AbortSignal=AbortSignal;w.AbortController=AbortController;
     w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
     w.matchMedia=q=>({matches:q.includes('max-width:1100px')&&viewport.width<=1100,media:q,addEventListener(){},removeEventListener(){}});
     Object.defineProperty(w,'innerWidth',{value:viewport.width});Object.defineProperty(w,'innerHeight',{value:viewport.height});
     w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
     w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
     w.print=()=>{w.testPrintCalls=(w.testPrintCalls||0)+1;};w.fetch=()=>{throw Error('Live fetch forbidden in synthetic tests');};
    },
    async evaluate(fn,arg){dom.window.__testArg=arg;const result=await dom.window.eval('('+fn.toString()+')(window.__testArg)');return clone(result);},
    async addScriptTag({content}){dom.window.eval(content);await tick();},
    async waitForFunction(fn,arg){for(let n=0;n<80;n++){if(await page.evaluate(fn,arg))return;await tick();}throw Error('Condition was not met: '+fn.toString());},
    locator(selector,options={}){return filtered(()=>Array.from(dom.window.document.querySelectorAll(selector)),options);},
    getByRole(role,options={}){return roleLocator(()=>[dom.window.document],role,options);},
    async selectOption(selector,value){return page.locator(selector).selectOption(value);},
    async fill(selector,value){return page.locator(selector).fill(value);},async click(selector){return page.locator(selector).click();},
    async inputValue(selector){return page.locator(selector)._resolve()[0].value;}
   };return page;
  },async close(){dom?.window.close();}};return context;
 },async close(){}};
}
module.exports={createDomBrowser};
