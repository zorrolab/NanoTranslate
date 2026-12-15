'use strict';
(() => {
  const pairs = new Map(), pendingPairs = new Set();
  const nanoCodes = new Set(['en','zh','zh-Hant','ja','de','fr','es']);
  const key = (from,to) => from+'→'+to;
  const marks = text => (text.match(/\{[\w.:~-]+\}|<\/?[a-z]+\d+\s*\/?>/gi)||[]).join('|');
  const valid = (source,text) => !!text.trim() && marks(source)===marks(text);
  const nanoAllowed = (a,b) => nanoCodes.has(a) && nanoCodes.has(b);
  async function nanoStatus(){
    try{return await globalThis.LanguageModel?.availability() || 'unavailable'}catch{return 'unavailable'}
  }
  async function status(from,to){
    if(pendingPairs.has(key(from,to)))return 'downloading';
    if(pairs.has(key(from,to)))return 'available';
    if(from===to)return 'same';
    try{return await globalThis.Translator?.availability({sourceLanguage:from,targetLanguage:to}) || 'unavailable'}catch{return 'unavailable'}
  }
  async function prepare(from,to,onProgress,timeout=150000){
    const k=key(from,to);
    if(!pairs.has(k)){
      // Chrome keeps the create() signal attached for the life of the translator.
      const c=new AbortController();
      const timer=setTimeout(()=>c.abort(),timeout);
      pendingPairs.add(k);
      const pending=Promise.resolve().then(()=>Translator.create({sourceLanguage:from,targetLanguage:to,signal:c.signal,
        monitor(m){m.addEventListener('downloadprogress',e=>onProgress?.(e.loaded));}
      })).finally(()=>{clearTimeout(timer);pendingPairs.delete(k)});
      pairs.set(k,pending);
      try{await pending}catch(err){pairs.delete(k);throw err}
      // Keep only a small number of active translation directions.
      if(pairs.size>6){
        const oldest=pairs.keys().next().value,old=pairs.get(oldest);
        pairs.delete(oldest);old.then(t=>t.destroy(),()=>{});
      }
    }
    return pairs.get(k);
  }
  async function native(from,to,text){
    const tr=await prepare(from,to,undefined,15000);
    try{return (await tr.translate(text,{signal:AbortSignal.timeout(25000)})).trim()}
    catch(e){pairs.delete(key(from,to));tr.destroy();throw e}
  }
  async function nano(from,to,text){
    const label=c=>c==='en'?'英文':c==='zh'?'简体中文':LocalRouting.label(c);
    const title=label(from)==='简体中文'?'中文':label(from);
    const task='请将下面的'+title+'翻译成'+label(to)+'。保留原意、语气、数字和占位符，只输出译文，不要解释。';
    const keep=marks(text)?'按原顺序完整保留所有占位符和标签。':'';
    const signal=AbortSignal.timeout(43000);
    const session=await LanguageModel.create({signal});
    try{return (await session.prompt(task+keep+'\n\n'+text,{signal})).trim()}
    finally{session.destroy()}
  }
  globalThis.Engines=Object.freeze({marks,valid,nanoAllowed,nanoStatus,status,prepare,native,nano,key});
})();
