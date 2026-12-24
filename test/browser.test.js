const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('../src/server');
const {runScenario}=require('../src/runner');
const {faults}=require('../src/contracts');
test('controlled browser scenarios',async t=>{
 const server=createServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 for(const id of ['price-null','price-type','title-missing','stock-null','http-500','offline']){
  const r=await runScenario(base,faults.find(f=>f.id===id));
  assert.equal(r.status,'passed',id+': '+JSON.stringify(r.injected));
 }
 const crash=await runScenario(base,faults.find(f=>f.id==='price-null'),true);
 assert.equal(crash.status,'failed');assert.ok(crash.injected.errors.length);
 const silent=await runScenario(base,faults.find(f=>f.id==='price-type'),true);
 assert.equal(silent.status,'failed');assert.equal(silent.injected.errors.length,0);
});

test('a hidden card invalidates the baseline',async t=>{
 const server=createServer();
 const serve=server.listeners('request')[0];
 server.removeAllListeners('request');
 server.on('request',(req,res)=>{
  if(req.url==='/products.js'){
   res.setHeader('Content-Type','application/javascript');
   res.end(require('node:fs').readFileSync('public/products.js','utf8')+
    '\nconst style=document.createElement("style");style.textContent="article:last-child{display:none}";document.head.append(style);');
  }else serve(req,res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>server.close(r)));
 const r=await runScenario('http://127.0.0.1:'+server.address().port,faults.find(f=>f.id==='price-null'));
 assert.equal(r.status,'inconclusive');
 assert.equal(r.baseline.checks.find(c=>c.name==='Catalog cards visible').pass,false);
});
