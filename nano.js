'use strict';
const ready=new Set();
const choice=()=>[el('from').value,el('to').value];
const stateLabels={available:'已就绪',downloadable:'可下载',downloading:'下载中',unavailable:'不可用'};
let total=0,detectorOK=false,missingPair=null,preparing=false,checkID=0,lastNative=restore('lastService')==='nano'?'nano':'native';
const notify=()=>post('state',{ready:[...ready],detector:detectorOK}).catch(()=>{});
function setPair(a,b){
 if(preparing||!a||a==='auto'||a===b)return;
 el('from').value=a;el('to').value=b;
}
async function inspect(){
 if(preparing)return;
 const [a,b]=choice(),id=++checkID;
 el('prepare').disabled=true;el('prepare').textContent='准备此方向';
 if(a===b)return ui('pack','请选择两种不同的语言。');
 ui('pack','正在检查语言包…');
 const s=await Promise.all([E.status(a,b),E.status(b,a)]);
 if(id!==checkID||preparing)return;
 ui('pack',s.map((v,i)=>(i?'反向':'正向')+' · '+(stateLabels[v]||'未就绪')).join('　'));
 for(const [i,k] of [E.key(a,b),E.key(b,a)].entries()){
   if(s[i]==='available')ready.add(k);else ready.delete(k);
 }
 el('prepare').disabled=['available','unavailable','downloading'].includes(s[0]);
 if(s[0]==='available')ui('prepare','此方向已就绪');
 notify();
}
el('from').onchange=el('to').onchange=inspect;
el('swap').onclick=()=>{const [a,b]=choice();setPair(b,a);inspect()};
el('prepare').onclick=async()=>{
 if(preparing)return;
 const [a,b]=choice(),bar=el('progress'),pair=R.label(a)+' → '+R.label(b);
 preparing=true;checkID++;
 for(const id of ['prepare','swap','from','to'])el(id).disabled=true;
 bar.hidden=false;bar.value=0;ui('pack','正在准备 '+pair+'…');
 try{
   await E.prepare(a,b,p=>bar.value=p);
   ready.add(E.key(a,b));ui('pack',pair+' 已就绪。可点击交换按钮准备反向翻译。');
   ui('prepare','此方向已就绪');notify();
 }catch{
   ready.delete(E.key(a,b));ui('pack','未能准备 '+pair+'。请检查网络与 Chrome 支持情况后重试。');
   el('prepare').disabled=false;
 }finally{bar.hidden=true;preparing=false;for(const id of ['swap','from','to'])el(id).disabled=false}
};
async function checkModels(){
 const nano=await E.nanoStatus();
 el('getNano').hidden=nano!=='downloadable';
 if(!el('getNano').disabled){
   el('nanoNote').hidden=nano!=='downloadable';
   ui('nanoNote','准备模型可能需要下载数 GB 的文件。请在网络和存储空间充足时操作。');
 }
 ui('modelState',stateLabels[nano]||'未就绪');
 let detector='unavailable';
 try{detector=await globalThis.LanguageDetector?.availability()||'unavailable'}catch{}
 detectorOK=detector==='available';
 ui('detector',stateLabels[detector]||'未就绪');el('detect').hidden=detectorOK||detector==='unavailable';
 el('availability').parentElement.title='Gemini Nano · '+(stateLabels[nano]||'检查中');
 ui('availability',nano==='available'?'Nano 已就绪':'Nano '+(stateLabels[nano]||'未就绪'));notify();
}
el('getNano').onclick=async()=>{
 el('getNano').disabled=true;ui('modelState','准备中…');
 try{
   const session=await LanguageModel.create({monitor(m){
     m.addEventListener('downloadprogress',ev=>ui('modelState','准备中 '+Math.round(ev.loaded*100)+'%'));
   }});
   session.destroy();el('getNano').disabled=false;
   await checkModels();
 }catch{
   ui('modelState','未就绪');ui('nanoNote','未能准备 Gemini Nano，请检查网络或稍后重试。');el('nanoNote').hidden=false;
 }finally{el('getNano').disabled=false}
};
el('detect').onclick=async()=>{
 el('detect').disabled=true;ui('detector','正在准备…');
 try{const detector=await LanguageDetector.create();detector.destroy();await checkModels()}
 catch{ui('detector','启用失败，请重试')}
 finally{el('detect').disabled=false}
};

let updateMode=Promise.resolve();
function syncMode(){
 const mode=chosen()==='auto'?'auto':'manual',manual=lastNative;
 updateMode=updateMode.catch(()=>{}).then(async()=>{
  const res=await post('mode',{mode,manual});
  if([404,403].includes(res.status))throw new Retired();
  if(!res.ok)throw Error();
 });
 return updateMode;
}
function renderMode(){
 const engine=chosen();
 if(engine!=='auto')lastNative=engine;
 ui('routeLabel',engine==='auto'?'自动路由':'手动选择');
 ui('policy',engine==='auto'?'当前使用自动路由，插件原地址和本页均按下表选择。':'当前手动指定 '+Policy.title(engine)+'。无法翻译时会直接提示原因。');
}
function readMode(){
 const saved=restore('mode');
 el(['native','nano'].includes(saved)?saved:'auto').checked=true;renderMode();
}
for(const id of ['auto','native','nano'])el(id).onchange=()=>{
 renderMode();persist('lastService',lastNative);persist('mode',chosen());
 syncMode().catch(()=>{});
 toast(chosen()==='auto'?'已启用自动路由':'已手动选择 '+Policy.title(chosen()));
};
window.addEventListener('storage',event=>{
 if(!event.key||event.key==='mode'){readMode();syncMode().catch(()=>{})}
 if(!event.key||event.key==='theme')applyTheme();
});

const records=el('records');
el('discard').onclick=()=>{
 records.replaceChildren();showActivity();
};
el('dismiss').onclick=()=>el('jobNotice').hidden=true;
function record(job,result,answers){
 const failed=!!result.error;
 const via={preview:'本页',page:'原地址',endpoint:'固定地址',request:'请求参数'}[job.routeSource]||'插件';
 const route=job.engine==='auto'?'自动路由':Policy.title(job.engine==='translator'?'native':job.engine);
 if(!failed){total+=answers.length;ui('count','本页 '+total.toLocaleString('zh-CN')+' 段')}
 const newRows=failed?[{a:R.canonical(job.source),b:R.canonical(job.target),elapsed:result.elapsed}]:answers;
 const items=document.createDocumentFragment();
 for(const row of newRows){
  const item=document.createElement('div');item.className='record'+(failed?' fail':'');item.setAttribute('role','listitem');
  const viaLabel=document.createElement('span');viaLabel.className='via';viaLabel.textContent=via;
  const time=document.createElement('time'),pair=document.createElement('span'),model=document.createElement('strong'),delay=document.createElement('small');
  time.dataset.via=via;time.textContent=new Date().toLocaleTimeString('zh-CN',{hour12:false});
  pair.textContent=(R.label(row.a)||'未知')+' → '+(R.label(row.b)||'未知');
  model.textContent=failed?'未完成':row.engine==='copy'?'保留原文':Policy.title(row.engine);
  if(!failed&&['native','nano'].includes(row.engine)){
    model.className='service';model.prepend(el(row.engine).nextElementSibling.querySelector('svg').cloneNode(true));
  }
  delay.textContent=duration(row.elapsed);
  item.title=[via,route,pair.textContent,model.textContent,row.fallback||result.error].filter(Boolean).join(' · ');
  item.setAttribute('aria-label',item.title+' · '+delay.textContent);item.append(time,viaLabel,pair,model,delay);items.append(item);
 }
 records.prepend(items);records.scrollTop=0;
 while(records.childElementCount>40)records.lastChild.remove();
 showActivity();
 if(job.routeSource!=='preview'){
   el('jobNotice').hidden=!(result.error||result.fallback);
   if(!el('jobNotice').hidden){
    const first=answers.find(x=>x.fallback),cause=result.error||first?.fallback;
    ui('jobMessage',failed?'插件翻译未完成。'+cause:'已改用 '+Policy.title(first.engine)+' 完成翻译。'+cause);
    missingPair=first?[first.a,first.b]:result.pair;
    el('suggest').hidden=!missingPair||missingPair[0]==='auto'||!cause?.includes('Chrome');
   }
 }
}
function status(text,state){
 ui('status',text);el('status').dataset.state=state;
}
async function processJob(job){
 if(job.routeSource==='page')job.engine=chosen();
 const result={id:job.id,route:job.engine},answers=[],start=performance.now();
 let pair;
 try{
   for(const [i,text] of job.items.entries()){
     const tick=performance.now();
     const answer=await Policy.translate(job,text,({a,b,engine})=>{
       pair=[a,b];status('翻译中'+(job.items.length>1?' '+(i+1)+'/'+job.items.length:''),'on');
       el('status').title=(R.label(a)||'原文')+' → '+R.label(b)+' · '+Policy.title(engine);
     });
     if(answer.engine==='native')ready.add(E.key(answer.a,answer.b));
     answers.push({...answer,elapsed:performance.now()-tick});
   }
   result.translations=answers.map(x=>x.row);result.engines=answers.map(x=>x.engine);
   result.fallback=answers.some(x=>x.fallback);
 }catch(e){result.error=e.message;result.code=e.code;result.pair=pair}
 result.elapsed=performance.now()-start;
 const reply=await post('reply',result);
 if([404,403].includes(reply.status))throw new Retired();
 if(!reply.ok)throw Error();
 const ack=await reply.json();
 if(!ack.ok)result.error='请求已超时，请减少每批段数后重试。';
 record(job,result,answers);notify();
}
class Retired extends Error{}
let wake=null;
el('retry').onclick=()=>wake?.();
window.addEventListener('online',()=>wake?.());
function pause(ms){
 return new Promise(resolve=>{
   const timer=setTimeout(finish,ms);
   function finish(){clearTimeout(timer);wake=null;resolve()}
   wake=finish;
 });
}
async function start(){
 if(!globalThis.LanguageModel&&!globalThis.Translator){
  status('未就绪','error');el('connection').hidden=false;el('retry').hidden=true;
  return ui('notice','当前 Chrome 未提供本机翻译接口，请使用具有内置翻译功能的 Chrome。');
 }
 let delay=1000;
 for(;;){
   try{
     await syncMode();connected=true;controls();el('connection').hidden=true;
     for(;;){
       status('本机在线','on');el('status').title='本机翻译服务已连接';
       const res=await fetch('next',{cache:'no-store',signal:AbortSignal.timeout(26000)});
       if([404,403].includes(res.status))throw new Retired();
       if(!res.ok)throw Error();
       const job=await res.json();delay=1000;
       if(job.id)await processJob(job);
     }
   }catch(e){
     connected=false;controls();status('已断开','error');el('connection').hidden=false;
     const retired=e instanceof Retired;el('retry').hidden=retired;
     if(retired)return ui('notice','服务已重新启动。请使用新打开的翻译页，可以关闭此页。');
     ui('notice','暂时无法连接本机服务，'+delay/1000+' 秒后重试。请确认终端仍在运行。');
     await pause(delay);delay=Math.min(15000,delay*2);
   }
 }
}
readMode();inspect();checkModels();start();
