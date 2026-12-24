const {chromium}=require('playwright');
const {inspect,mutate}=require('./contracts');
function exportTest(fault, mode='robust') {
 return `const {test, expect}=require('@playwright/test');
test(${JSON.stringify('Catalog handles '+fault.label)}, async ({page})=>{
 await page.route('**/api/products',async route=>{
  const f=${JSON.stringify(fault)};
  if(f.kind==='abort')return route.abort('failed');
  if(f.kind==='http')return route.fulfill({status:500,body:'Unavailable'});
  const response=await route.fetch(); const data=await response.json();
  if(f.kind==='delay')await new Promise(r=>setTimeout(r,3000));
  if(f.kind==='null')data[0][f.field]=null;
  if(f.kind==='omit')delete data[0][f.field];
  if(f.kind==='type')data[0][f.field]='invalid';
  if(f.kind==='empty')data[0][f.field]=[];
  await route.fulfill({response,json:data});
 });
 await page.goto('/products?mode=${mode}');
 ${['http','abort'].includes(fault.kind)
 ? "await expect(page.getByText('Catalog unavailable')).toBeVisible(); await expect(page.getByRole('button',{name:'Retry'})).toBeVisible();"
 : "await expect(page.locator('#catalog article').first()).toBeVisible();\n"+(fault.field==='price' ? "await expect(page.getByText('Price unavailable')).toBeVisible(); await expect(page.getByRole('button',{name:'Add to cart'}).first()).toBeDisabled();" : fault.field==='title' ? "await expect(page.getByText('Product unavailable')).toBeVisible();" : fault.field==='stock' ? "await expect(page.getByRole('button',{name:'Add to cart'}).first()).toBeDisabled();" : "await expect(page.getByRole('heading',{name:'Wireless Headphones'})).toBeVisible();")}
});\n`;
}
async function runScenario(base,fault,fragile=false,artifacts=null,onProgress=()=>{}) {
 const browser=await chromium.launch({headless:true});
 try {
  async function run(inject) {
   const context=await browser.newContext();
   if(artifacts)await context.tracing.start({screenshots:true,snapshots:true});
   const page=await context.newPage();
   const errors=[];let intercepted=0, contract=null;
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>window.addEventListener('error',()=>{window.__resilixError=true}));
   await page.route('**/api/products',async route=>{
    if(!inject)return route.continue();
    intercepted++;
    if(fault.kind==='abort')return route.abort('failed');
    if(fault.kind==='http')return route.fulfill({status:500,body:'Unavailable'});
    const response=await route.fetch(); let data=await response.json();
    if(fault.kind==='delay')await new Promise(r=>setTimeout(r,3000));
    data=mutate(data,fault); contract=inspect(data);
    return route.fulfill({response,json:data});
   });
   await page.goto(base+'/products?mode='+(fragile?'fragile':'robust'));
   await page.waitForFunction(()=>!document.querySelector('#catalog').textContent.includes('Loading…') || window.__resilixError,{},{timeout:10000}).catch(()=>{});
   const text=await page.locator('#catalog').innerText();
   const cards=await page.locator('#catalog article').count();
   const checks=[];
   const check=(name,pass)=>checks.push({name,pass});
   if(inject && ['http','abort'].includes(fault.kind)){
    check('Recovery message visible',text.includes('Catalog unavailable'));
    check('Retry available',await page.getByRole('button',{name:'Retry'}).count()>0);
   } else {
    check('Catalog cards visible',cards===3);
    check('No invalid output',! /NaN|undefined|₹0\.00/.test(text));
    if(inject && fault.field==='price') {
     check('Price fallback visible',text.includes('Price unavailable'));
     check('Purchase disabled',await page.getByRole('button',{name:'Add to cart'}).first().isDisabled().catch(()=>false));
    }
    if(inject && fault.field==='title')check('Title fallback visible',text.includes('Product unavailable'));
    if(inject && fault.field==='stock')check('Purchase disabled',await page.getByRole('button',{name:'Add to cart'}).first().isDisabled().catch(()=>false));
   }
   check('No uncaught errors',errors.length===0);
   const result={checks,errors,intercepted,contract,text:text.slice(0,400),passed:checks.every(c=>c.pass)};
   if(artifacts){
    const fs=require('node:fs'),path=require('node:path');fs.mkdirSync(artifacts,{recursive:true});
    const name=inject?'injected':'baseline';
    await page.screenshot({path:path.join(artifacts,name+'.png')});
    await context.tracing.stop({path:path.join(artifacts,name+'.zip')});
   }
   await context.close();return result;
  }
  onProgress('Running baseline');
  const baseline=await run(false);
  onProgress('Replaying with injected fault');
  const injected=await run(true);
  onProgress('Evaluating assertions');
  const status=!baseline.passed||!injected.intercepted?'inconclusive':injected.passed?'passed':'failed';
  return {fault,status,baseline,injected,mode:fragile?'fragile':'robust',test:exportTest(fault,fragile?'fragile':'robust'),explanation:status==='failed' ? 'The injected response caused one or more visible checks to fail. Review the failed checks and browser errors before changing the component.' : status==='inconclusive'?'Baseline or interception could not be verified.':'The catalog satisfied the configured checks under this fault.'};
 } finally {await browser.close()}
}
module.exports={runScenario,exportTest};
