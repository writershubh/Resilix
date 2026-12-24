const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {faults} = require('./contracts');
const products = [
 {id:1,title:'Wireless Headphones',price:1499,stock:8,images:['headphones'],rating:{average:4.6,count:128}},
 {id:2,title:'Mechanical Keyboard',price:2499,stock:12,images:['keyboard'],rating:{average:4.8,count:84}},
 {id:3,title:'Portable Speaker',price:1899,stock:5,images:['speaker'],rating:{average:4.4,count:61}}
];
function createServer() {
 return http.createServer(async (req,res)=>{
  const url = new URL(req.url,'http://localhost');
  const send = (status,type,body)=>{res.writeHead(status,{'content-type':type});res.end(body)};
  if (url.pathname === '/api/products') return send(200,'application/json',JSON.stringify(products));
  if (url.pathname === '/api/faults') return send(200,'application/json',JSON.stringify(faults));
  if(url.pathname==='/api/explain' && req.method==='POST'){
   let body='';for await(const chunk of req){body+=chunk;if(body.length>20000)return send(413,'text/plain','Too large')}
   try{
    const input=JSON.parse(body);
    const fault=faults.find(f=>f.id===input.fault?.id);
    if(!fault || !Array.isArray(input.injected?.checks) || !Array.isArray(input.injected?.errors))return send(400,'application/json','{"error":"Invalid evidence"}');
    // Restrict outbound fields to known check names and fixed error categories.
    const names=new Set(['Catalog cards visible','No invalid output','Price fallback visible','Purchase disabled','Title fallback visible','No uncaught errors','Recovery message visible','Retry available']);
    const safe={fault,status:['passed','failed','inconclusive'].includes(input.status)?input.status:'inconclusive',
     injected:{checks:input.injected.checks.filter(c=>names.has(c.name)).map(c=>({name:c.name,pass:c.pass===true})),
      errors:input.injected.errors.slice(0,10).map(e=>String(e).includes('toFixed')?'toFixed':'error')},
     explanation:'Inspect the failed browser assertions and the corresponding rendering logic.'};
    return send(200,'application/json',JSON.stringify(await require('./explain').explain(safe)));
   }catch(e){return send(500,'application/json',JSON.stringify({error:e.message}))}
  }
  if (url.pathname === '/api/run' && req.method === 'POST') {
   let body=''; for await (const chunk of req) {body+=chunk;if(body.length>4096)return send(413,'text/plain','Too large')}
   try {
    const input=JSON.parse(body); const fault=faults.find(f=>f.id===input.fault);
    if(!fault)return send(400,'application/json','{"error":"Unknown fault"}');
    const {runScenario}=require('./runner');
    res.writeHead(200,{'content-type':'application/x-ndjson','cache-control':'no-store'});
    const emit=x=>res.write(JSON.stringify(x)+'\n');
    try {
     const result=await runScenario('http://127.0.0.1:'+serverPort(req),fault,input.mode==='fragile',null,stage=>emit({stage}));
     emit({result});
    } catch(e) {emit({error:e.message})}
    return res.end();
   } catch(e) {return send(500,'application/json',JSON.stringify({error:e.message}))}
  }
  const files={'/':'index.html','/products':'products.html','/style.css':'style.css','/app.js':'app.js','/products.js':'products.js'};
  const file=files[url.pathname]; if(!file)return send(404,'text/plain','Not found');
  const type=file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html';
  send(200,type,fs.readFileSync(path.join(__dirname,'../public',file)));
 });
}
function serverPort(req){return req.socket.localPort}
if(require.main===module)createServer().listen(Number(process.env.PORT||3000),'127.0.0.1',function(){console.log('Resilix http://127.0.0.1:'+this.address().port)});
module.exports={createServer,products};
