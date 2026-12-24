const {chromium}=require('playwright');
const {createServer}=require('../src/server');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const server=createServer().listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
  browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.selectOption('#fault','price-null');
  await page.click('#run');
  await page.getByRole('heading',{name:'PASSED',exact:true}).waitFor({timeout:30000});
  await page.click('#explain');
  await page.getByText('local:',{exact:false}).waitFor();
  fs.mkdirSync('evidence',{recursive:true});
  await page.screenshot({path:'evidence/dashboard.png',fullPage:true});
  assert.equal(await page.locator('#export').isVisible(),true);
  console.log('Dashboard run, explanation and export control verified');
 }catch(e){console.error(e);process.exitCode=1}
 finally{if(browser)await browser.close();server.close()}
});
