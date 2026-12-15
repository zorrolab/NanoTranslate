'use strict';
const el=id=>document.getElementById(id), R=LocalRouting, E=Engines;
const post=(path,data,timeout=9000)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(timeout)});
const ui=(id,text)=>{el(id).textContent=text};
const duration=ms=>ms<1000?Math.max(1,Math.round(ms))+' ms':(ms/1000).toFixed(2)+' s';
const restore=key=>{try{return localStorage.getItem(key)}catch{return null}};
const persist=(key,value)=>{try{localStorage.setItem(key,value)}catch{toast('当前浏览器只允许本次使用，设置无法保存。')}};
let toastTimer;
function toast(text){
 clearTimeout(toastTimer);ui('toast',text);el('toast').hidden=false;
 toastTimer=setTimeout(()=>el('toast').hidden=true,2900);
}
function applyTheme(){
 const theme=restore('theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
 document.documentElement.dataset.theme=theme;
 el('theme').title=theme==='dark'?'切换为浅色':'切换为深色';
 el('theme').setAttribute('aria-label',el('theme').title);
}
applyTheme();
el('theme').onclick=()=>{persist('theme',document.documentElement.dataset.theme==='dark'?'light':'dark');applyTheme()};
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',applyTheme);
for(const modal of document.querySelectorAll('dialog')){
 modal.querySelector('[data-close]').onclick=()=>modal.close();
 modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const b=modal.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close();
 });
}
for(const opener of document.querySelectorAll('[data-open]'))opener.onclick=()=>{
 document.querySelector('dialog[open]')?.close();
 const dialog=el(opener.dataset.open);el('toast').hidden=true;
 if(dialog.id==='models'){
   if(opener===el('suggest')&&missingPair)setPair(...missingPair);
   if(opener.closest('#problem')&&errorPair)setPair(...errorPair);
   inspect();checkModels();
 }
 if(dialog.id==='plugin')refreshAddress();
 dialog.showModal();
};
const field=el('url'),baseUrl=field.value,address=el('routeAddress');
function refreshAddress(){
 field.type='password';field.value=baseUrl+address.value;
 ui('addressHint',address.value?'此地址固定使用「'+address.selectedOptions[0].text+'」，不受首页选择影响。':'沿用原地址即可。首页切换服务后，下一批插件请求会随之切换。');
 ui('copied','地址包含本机密钥，请勿分享。');
}
address.onchange=refreshAddress;
el('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(field.value);ui('copied','地址已复制，请粘贴到插件的自定义接口。')}
 catch{field.type='text';field.select();ui('copied','无法直接写入剪贴板，请按 ⌘ C 复制。')}
};
field.onblur=()=>field.type='password';
el('plugin').onclose=()=>field.type='password';
refreshAddress();

const input=el('input'),source=el('source'),target=el('target');
const availableCodes=['zh','en','ja','zh-Hant',...R.codes.filter(c=>!['en','ja','zh','zh-Hant'].includes(c))];
for(const id of ['source','target','from','to']){
 if(id==='source')source.add(new Option('自动识别','auto'));
 for(const code of availableCodes)el(id).add(new Option(R.label(code),code));
}
source.value='auto';target.value='zh';el('from').value='en';el('to').value='zh';
let running=false,connected=false,detected=null,revision=0,errorPair=null;
const chosen=()=>document.querySelector('input[name=route]:checked').value;
function controls(){
 const text=input.value;
 ui('length',text.length.toLocaleString('en-US')+' / 3,000');
 languageLabels();el('translate').dataset.busy=running;el('translate').querySelector('span').textContent=running?'翻译中':'翻译';
 el('clear').hidden=!text;el('sample').hidden=!!text;
 el('translate').disabled=running||!connected||!text.trim();
 const noDirection=source.value==='auto'&&!detected;
 el('reverse').disabled=noDirection&&!!text.trim();
 el('reverse').title=el('reverse').disabled?'翻译后可交换已识别的语言':'交换语言和文本';
}
function view(name){
 el('result').dataset.view=name;
 for(const id of ['empty','translated','loading','problem'])el(id).hidden=id!==name;
 el('copyText').disabled=name!=='translated';
 if(name!=='translated'){ui('translated','');ui('meta','');el('copyText').classList.remove('copied');el('copyText').querySelector('span').textContent='复制译文'}
}
function reset(){
 revision++;detected=null;errorPair=null;source.options[0].text='自动识别';
 view('empty');controls();
}
input.addEventListener('input',reset);
input.addEventListener('paste',e=>{
 const value=e.clipboardData?.getData('text/plain')||'';
 if(value.length+input.value.length-(input.selectionEnd-input.selectionStart)>3000){
   e.preventDefault();toast('粘贴后会超过 3,000 字符，请分段翻译。');
 }
});
source.onchange=target.onchange=reset;
el('clear').onclick=()=>{input.value='';reset();input.focus()};
el('paste').onclick=async()=>{
 try{
   const value=await navigator.clipboard.readText();
   if(!value.trim())return toast('剪贴板中没有可翻译的文字。');
   if(value.length>3000)return toast('单次最多 3,000 字符，请分段粘贴。');
   input.value=value;reset();input.focus();
 }catch{input.focus();toast('请按 ⌘ V 粘贴文本。')}
};
el('sample').onclick=()=>{
 source.value='auto';target.value='zh';
 input.value='The best way to predict the future is to create it.';
 reset();input.focus();
};
el('reverse').onclick=()=>{
 const a=source.value==='auto'?detected||(target.value==='en'?'zh':'en'):source.value;
 if(!el('translated').hidden&&el('translated').textContent.length>3000)return toast('译文已超过 3,000 字符，请复制后分段翻译。');
 if(!el('translated').hidden)input.value=el('translated').textContent;
 source.value=target.value;target.value=a;
 reset();input.focus();
};
let copiedTimer;
el('copyText').onclick=async()=>{
 try{await navigator.clipboard.writeText(el('translated').textContent);const b=el('copyText');b.classList.add('copied');b.querySelector('span').textContent='已复制';clearTimeout(copiedTimer);
 copiedTimer=setTimeout(()=>{b.classList.remove('copied');b.querySelector('span').textContent='复制译文'},1700)}
 catch{
   const r=document.createRange();r.selectNodeContents(el('translated'));
   const s=window.getSelection();s.removeAllRanges();s.addRange(r);toast('译文已选中，请按 ⌘ C 复制。');
 }
};
input.addEventListener('keydown',e=>{
 if(!e.isComposing&&e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();el('translate').click()}
});
async function preview(){
 if(running||!connected||!input.value.trim())return;
 if(input.value.length>3000)return toast('单次最多 3,000 字符，请分段翻译。');
 const turn=revision,engine=chosen(),a=source.value,b=target.value,text=input.value;
 running=true;controls();ui('step','正在翻译…');view('loading');
 const timer=setTimeout(()=>{if(revision===turn)ui('step','正在等待本机模型，首次加载可能需要几十秒…')},4000);
 try{
   const response=await post('preview',{source_lang:a,target_lang:b,text_list:[text],engine},70000);
   const data=await response.json();
   if(turn!==revision)return;
   if(!response.ok)throw Error(data.error||'请确认本机翻译服务已连接。');
   const row=data.translations[0],model=data.engines[0];
   detected=R.canonical(row.detected_source_lang);
   if(detected==='auto')detected=null;
   if(a==='auto'&&detected)source.options[0].text=R.label(detected)+'（已识别）';
   el('translated').lang=b;ui('translated',row.text);
   ui('meta',(model==='copy'?'保留原文':Policy.title(model))+' · '+duration(data.elapsed)+(data.fallback?' · 已自动切换':''));
   view('translated');el('translated').scrollTop=0;
 }catch(e){
   if(turn!==revision)return;
   ui('reason',e.name==='Error'?e.message:'未能收到本机译文，请检查连接后重试。');view('problem');
   const code=a==='auto'?await R.detect(text):a;
   if(turn===revision&&code&&code!==b)errorPair=[code,b];
 }finally{clearTimeout(timer);running=false;controls()}
}
el('translate').onclick=preview;
// Responsive controls for editing, language selection and the recent activity list.
const body=document.body,root=document.documentElement;
const picker=el('picker'),fonts=el('fonts'),search=el('search'),list=el('matches');
const $=selector=>document.querySelector(selector);
const compact=matchMedia('(max-width:560px)');
const normalSize=()=>compact.matches?18:20;
let size=Number(restore('fontSize'))||normalSize();
function setSize(v){
 size=Math.max(16,Math.min(30,v));
 root.style.setProperty('--size',size+'px');
 ui('currentSize',size+' px');
 for(const b of document.querySelectorAll('[data-zoom]'))b.disabled=b.dataset.zoom==='1'?size>=30:size<=16;
 el('defaultFont').disabled=size===normalSize();
}
for(const b of document.querySelectorAll('[data-zoom]'))b.onclick=()=>{setSize(size+Number(b.dataset.zoom)*2);persist('fontSize',String(size))};
el('defaultFont').onclick=()=>{setSize(normalSize());try{localStorage.removeItem('fontSize')}catch{}};
compact.addEventListener('change',()=>setSize(Number(restore('fontSize'))||normalSize()));
setSize(size);
function focusMode(){
 const active=body.classList.toggle('focus');
 const b=el('expand');
 b.setAttribute('aria-pressed',String(active));
 b.title=active?'退出专注模式 (Esc)':'专注模式';b.setAttribute('aria-label',b.title);
 window.scrollTo({top:0});
}
el('expand').onclick=focusMode;
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&body.classList.contains('focus')&&!$('dialog[open],:popover-open'))focusMode();
});
function placePopup(p,anchor){
 const r=anchor.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;
 const x=anchor===el('type')?r.left-6:r.left+r.width/2-w/2;
 const top=r.bottom+10+h>innerHeight-12&&r.top>h+20?r.top-h-10:r.bottom+10;
 p.style.left=Math.max(12,Math.min(innerWidth-w-12,x))+'px';
 p.style.top=Math.max(12,Math.min(innerHeight-h-12,top))+'px';
}
fonts.addEventListener('toggle',()=>{if(fonts.matches(':popover-open'))placePopup(fonts,el('type'))});
const english=new Intl.DisplayNames('en',{type:'language'});
let openFor,activeLang=-1,visibleLangs=[];
const words={zh:'zh-cn zhongwen 中文 汉语 simplified chinese','zh-Hant':'zh-tw 繁中 中文 traditional chinese',auto:'detect auto 自动',ja:'japanese riyu 日文',en:'english yingyu 英文',ko:'韩文 korean'};
function languageLabels(){
 for(const b of document.querySelectorAll('[data-lang]')){
   const field=el(b.dataset.lang),a=field===source;
   const code=field.value,label=a&&code==='auto'&&detected?R.label(detected):R.label(code);
   b.querySelector('span').textContent=label;
   const desc=(a?'原文语言，':'目标语言，')+label+(a&&code==='auto'&&detected?'，已自动识别':'');
   b.title=desc;b.setAttribute('aria-label',desc);
 }
}
function highlight(i,scroll=true){
 if(!visibleLangs.length){activeLang=-1;search.removeAttribute('aria-activedescendant');return}
 activeLang=(i+visibleLangs.length)%visibleLangs.length;
 for(const [j,node] of Array.from(list.children).entries())node.classList.toggle('highlight',j===activeLang);
 const selected=list.children[activeLang];search.setAttribute('aria-activedescendant',selected.id);
 if(scroll)selected.scrollIntoView({block:'nearest'});
}
function pick(code){
 const field=el(openFor.dataset.lang);
 if(field.value!==code){field.value=code;field.dispatchEvent(new Event('change'))}
 picker.hidePopover();openFor.focus({preventScroll:true});
}
function filterLanguages(){
 const field=el(openFor.dataset.lang),term=search.value.toLowerCase().trim();
 visibleLangs=Array.from(field.options,x=>x.value).filter(c=>{
  const langs=c==='auto'?'':english.of(c);
  return [c,langs,words[c],R.label(c)].join(' ').toLowerCase().includes(term);
 });
 if(term)visibleLangs.sort((a,b)=>Number(b.toLowerCase()===term)-Number(a.toLowerCase()===term));
 list.replaceChildren();el('noMatch').hidden=visibleLangs.length>0;
 for(const [i,code] of visibleLangs.entries()){
   const row=document.createElement('div'),name=document.createElement('span'),abbr=document.createElement('span');
   row.id='lang-'+code;row.setAttribute('role','option');row.setAttribute('aria-selected',String(code===field.value));
   name.textContent=R.label(code);abbr.className='key';abbr.textContent=code==='auto'?'':code==='zh'?'zh-CN':code==='zh-Hant'?'zh-TW':code;
   row.append(name,abbr);
   if(code===field.value)row.append($('#copyText .i-check').cloneNode(true));
   row.onclick=()=>pick(code);row.onpointermove=()=>{if(activeLang!==i)highlight(i,false)};
   list.append(row);
 }
 highlight(term?0:Math.max(0,visibleLangs.indexOf(field.value)));
}
for(const b of document.querySelectorAll('[data-lang]')){
 b.onclick=()=>{
  if(picker.matches(':popover-open'))picker.hidePopover();
  openFor=b;search.value='';ui('langTitle',b.dataset.lang==='source'?'原文语言':'目标语言');
  picker.showPopover({source:b});b.setAttribute('aria-expanded','true');
  filterLanguages();placePopup(picker,b);search.focus({preventScroll:true});
 };
}
picker.addEventListener('toggle',e=>{for(const b of document.querySelectorAll('[data-lang]'))b.setAttribute('aria-expanded',String(b===openFor&&e.newState==='open'))});
search.oninput=filterLanguages;
search.onkeydown=e=>{
 if(e.isComposing)return;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();highlight(activeLang+(e.key==='ArrowDown'?1:-1))}
 if(e.key==='Enter'&&activeLang!==-1){e.preventDefault();pick(visibleLangs[activeLang])}
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();picker.hidePopover();openFor.focus({preventScroll:true})}
 if(e.key==='Tab')picker.hidePopover();
};
for(const ev of ['scroll','resize'])window.addEventListener(ev,()=>{
 if(picker.matches(':popover-open'))placePopup(picker,openFor);
 if(fonts.matches(':popover-open'))placePopup(fonts,el('type'));
},{passive:true});
languageLabels();
const toggle=el('historyToggle');
function showActivity(){
 const empty=el('records').childElementCount===0;
 toggle.disabled=empty;el('discard').hidden=empty;el('blank').hidden=!empty;
 if(empty)toggle.setAttribute('aria-expanded','true');
 el('records').hidden=empty||toggle.getAttribute('aria-expanded')==='false';
}
toggle.onclick=()=>{toggle.setAttribute('aria-expanded',toggle.getAttribute('aria-expanded')==='true'?'false':'true');showActivity()};
showActivity();

controls();
// The illustration belongs only to an empty result. Draw once per appearance.
function lake(){
 const canvas=el('lake'),ctx=canvas.getContext('2d');
 const night=root.dataset.theme==='dark';
 const paint=night?['#566c6b','#486966','#38605b','#326158','#1c423d','#112e2b','#0e2424']:['#d5e4e2','#c5dcd7','#afd1ca','#94bcb3','#7ba79c','#558b7f','#356a5e'];
 const paper=night?'#1d2324':'#f8faf9',bright=night?'#b7e5cd':'#58a993';
 let seed=31415;
 function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
 function fill(c,a=1){ctx.globalAlpha=a;ctx.fillStyle=c}
 function polygon(points,c,a){
  fill(c,a);ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.closePath();ctx.fill();
 }
 function line(points,c,a=1,width=.6){
  ctx.lineWidth=width;ctx.strokeStyle=c;ctx.globalAlpha=a;
  ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.stroke()
 }
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,740,350);
 ctx.save();ctx.beginPath();ctx.rect(0,0,740,270);ctx.clip();
 const sunX=472,sunY=86;
 const box=canvas.getBoundingClientRect();
 const aspect=box.width?box.width*350/(740*box.height):1;
 const sun=aspect<.85?29:26;
 if(night)for(let i=0;i<70;i++){
   const x=rnd()*740,y=18+rnd()*128;
   fill(bright,.2+rnd()*.52);ctx.beginPath();ctx.arc(x,y,.29+rnd()*.81,0,Math.PI*2);ctx.fill();
 }
 fill(bright,night?.82:.69);ctx.beginPath();ctx.ellipse(sunX,sunY,sun,sun*aspect,0,0,Math.PI*2);ctx.fill();
 // Across the valley, haze reduces contrast on distant ridges.
 for(let i=0;i<19;i++){
   const y=121+rnd()*43,x=350+rnd()*360,w=rnd()*74;
   line([[x,y],[x+w,y]],paper,.68,.35+rnd()*1.4);
 }
 function pine(x,y,h,color,alpha){
   const tree=[[x,y-h]];
   for(let side of [-1,1]){
    const points=[];
    for(let i=1;i<=13;i++){
      const dy=i/14,w=h*(.12+rnd()*.16)*dy;
      points.push([x+side*w,y-h*(1-dy)],[x+side*w*.31,y-h*(1-dy+.025)]);
    }
    if(side===1){tree.push([x,y]);points.reverse()}
    tree.push(...points);
   }
   polygon(tree,color,alpha);
 }
 function ridge(nodes,c,opacity,rough,trees=0){
   const trace=[];
   function step(x0,y0,x1,y1,r){
    if(x1-x0<1.6){trace.push([x0,y0]);return}
    const m=(x0+x1)/2,my=(y0+y1)/2+(rnd()-.5)*r;
    step(x0,y0,m,my,r*.63);step(m,my,x1,y1,r*.63);
   }
   for(let i=1;i<nodes.length;i++)step(...nodes[i-1],...nodes[i],rough);
   const end=nodes.at(-1);trace.push(end);
   polygon([...trace,[end[0],258],[nodes[0][0],258]],c,opacity);
   if(trees) for(const [x,y] of trace){if(rnd()<.8)pine(x,y+3,3+rnd()*trees,c,.75)}
   for(let i=0;i<460;i++){
     const [x,y]=trace[Math.floor(rnd()*trace.length)],l=rnd()*rnd()*20;
     line([[x,y+2],[x-l*.65,y+2+l]],paper,.085,.45);
   }
 }
 ridge([[-2,140],[63,169],[96,153],[136,175],[186,140],[228,153],[265,132],[296,144],[360,110],[391,119],[443,162],[509,134],[554,113],[614,135],[665,88],[742,131]],paint[0],.36,17);
 ridge([[-2,166],[44,155],[100,194],[163,170],[233,125],[265,157],[301,151],[326,165],[371,157],[426,187],[481,167],[550,141],[615,160],[694,109],[742,92]],paint[1],.59,15);
 ridge([[-2,130],[42,151],[97,161],[160,193],[200,176],[271,188],[320,166],[365,181],[412,207],[447,203],[527,172],[579,184],[636,139],[671,150],[746,101]],paint[2],.76,13,4);
 ridge([[-1,162],[62,195],[91,187],[151,199],[225,211],[274,214],[401,224],[485,207],[551,205],[608,165],[663,172],[707,139],[743,138]],paint[3],.84,9,7);
 // Thin mist above the lake, reflected by broken horizontal strokes.
 for(let i=0;i<1000;i++){
   const x=rnd()*740,y=177+rnd()*58,w=rnd()*128;
   line([[x-w,y],[x+w,y]],paper,(y-174)/740,rnd()*1.4)
 }
 ridge([[-1,169],[32,182],[95,213],[126,206],[186,230],[243,235],[285,242],[342,243],[350,245]],paint[4],.93,8,11);
 ridge([[441,246],[525,234],[567,216],[608,203],[667,190],[716,171],[743,159]],paint[4],.95,8,13);
 fill(paper,1);ctx.fillRect(0,246,740,200);
 for(let i=0;i<280;i++){
   const x=rnd()*740,y=246+Math.pow(rnd(),2)*23,l=1+rnd()*53;
   line([[x-l,y],[x+l,y]],paint[3],.13+rnd()*.12,.25+rnd()*.65)
 }
 ctx.restore();
 for(let i=0;i<90;i++){
   const x=rnd()*740,y=250+Math.pow(rnd(),2)*40,l=1+rnd()*23;
   line([[x-l,y],[x+l,y]],paint[3],.18,.4+rnd()*.5)
 }
 for(const [x,y,w,dir] of [[304,103,13,-1],[327,92,9,1],[345,87,6,-1],[287,90,7,1],[245,118,6,-1]]){
   const col=night?bright:paint[6];ctx.beginPath();ctx.moveTo(x-w,y);ctx.quadraticCurveTo(x-w*.5,y-1,x,y+w*.27);
   ctx.quadraticCurveTo(x+w/2,y-w*.25,x+w,y-w*.16*dir);ctx.strokeStyle=col;ctx.lineWidth=w*.135;ctx.globalAlpha=.9;ctx.stroke();
 }
 function bank(points,c){
   for(let i=1;i<points.length;i++){
    const [x0,y0]=points[i-1],[x1,y1]=points[i];
    for(let x=x0;x<x1;x+=1+rnd()*3){
     const y=y0+(y1-y0)*(x-x0)/(x1-x0);
     pine(x,y+3,(.35+rnd()*.8)*(256-y)*.77,c,.78+rnd()*.2)
    }
   }
   polygon(points,c,1);
 }
 bank([[-1,209],[57,236],[107,244],[147,245],[187,253],[0,253]],paint[5]);
 bank([[563,254],[604,246],[645,235],[676,229],[708,215],[742,205],[742,254]],paint[5]);
 for(const [x,y,h] of [[8,237,65],[30,243,43],[44,241,72],[59,249,59],[68,249,35],[644,250,28],[669,251,37],[690,247,52],[704,247,33],[725,247,89],[739,248,62]])pine(x,y,h,paint[6],1);
 polygon([[0,224],[68,248],[101,255],[0,255]],paint[6],1);
 polygon([[606,256],[684,246],[742,216],[742,256]],paint[6],1);
 // A single skiff, mast and sail.
 for(let i=0;i<29;i++){
   const y=247+rnd()*35,x=sunX+rnd()*32-16;
   line([[x-4-rnd()*9,y],[x+3+rnd()*6,y]],bright,night?.21:.32,.74);
 }
 const boat=night?'#101f20':paint[6];
 polygon([[367,262],[412,262],[404,266],[376,266]],boat,1);
 polygon([[391,223],[391,260],[372,260]],night?'#bbdbcb':'#fcfffd',.94);
 polygon([[393,238],[406,260],[393,260]],bright,.88);
 line([[392,221],[392,263]],boat,1,1.1);
 for(let i=0;i<11;i++){const y=268+rnd()*12,x=390+rnd()*18-9;line([[x-7,y],[x+7,y]],paint[4],.46,.6)}
 ctx.globalAlpha=1;
}
let frame=0;
function paintLake(){
 cancelAnimationFrame(frame);
 frame=requestAnimationFrame(()=>{if(el('result').dataset.view==='empty')lake()});
}
new ResizeObserver(paintLake).observe(el('lake'));
new MutationObserver(paintLake).observe(root,{attributes:true,attributeFilter:['data-theme']});
