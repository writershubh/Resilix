const $=s=>document.querySelector(s);
let result;
fetch('/api/faults').then(r=>r.json()).then(fs=>fs.forEach(f=>{const o=document.createElement('option');o.value=f.id;o.textContent=f.family+' · '+f.label;$('#fault').append(o)}));
$('#run').onclick=async()=>{
 result=null;$('#run').disabled=true;$('#results').textContent='Running baseline and fault replay…';$('#export').hidden=true;$('#explain').hidden=true;$('#explanation').textContent='';
 try{
  const r=await fetch('/api/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fault:$('#fault').value,mode:$('#mode').value})});
  if(!r.ok)throw Error((await r.json()).error);
  const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='';
  while(true){
   const {value,done}=await reader.read();if(done)break;
   buffer+=decoder.decode(value,{stream:true});
   const lines=buffer.split('\n');buffer=lines.pop();
   for(const line of lines){if(!line)continue;const msg=JSON.parse(line);
    if(msg.error)throw Error(msg.error);
    if(msg.stage)$('#results').textContent=msg.stage+'…';
    if(msg.result)result=msg.result;
   }
  }
  if(!result)throw Error('Run ended without a result');
  const area=$('#results');area.replaceChildren();
  function add(tag,txt,cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;area.append(e)}
  add('h3',result.status.toUpperCase(),result.status==='passed'?'pass':'fail');
  add('p','Baseline: '+(result.baseline.passed?'passed':'failed')+' · Intercepted: '+result.injected.intercepted);
  add('p','Contract: '+(result.injected.contract ? result.injected.contract.valid?'valid':'violated':'not applicable'));
  result.injected.checks.forEach(c=>add('div',(c.pass?'✓ ':'✕ ')+c.name,'check '+(c.pass?'pass':'fail')));
  if(result.injected.errors.length)add('pre',result.injected.errors.join('\n'));
  add('p',result.explanation);$('#export').hidden=false;$('#explain').hidden=false;
 }catch(e){$('#results').textContent=e.message}
 finally{$('#run').disabled=false}
};
$('#export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([result.test],{type:'text/javascript'}));a.download='resilix-'+result.fault.id+'.spec.js';a.click();URL.revokeObjectURL(a.href)};

$('#explain').onclick=async()=>{
 $('#explanation').textContent='Preparing explanation…';
 try{
  const r=await fetch('/api/explain',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(result)});
  const data=await r.json();if(!r.ok)throw Error(data.error);
  $('#explanation').textContent=data.source+': '+data.text;
 }catch(e){$('#explanation').textContent=e.message}
};
