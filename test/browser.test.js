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
