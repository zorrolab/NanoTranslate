'use strict';
(() => {
  const R=LocalRouting, E=Engines;
  const preferred=new Set(['zh→en','ja→zh','zh→ja']);
  const describe='英译中优先 Chrome Translator。中译英、中日互译优先 Gemini Nano。其他方向先检查本地语言包。';
  const title=k=>k==='native'?'Chrome Translator':k==='nano'?'Gemini Nano':'原文';
  const external=c=>c==='zh'?'zh-CN':c==='zh-Hant'?'zh-TW':c;
  const unsupported=msg=>Object.assign(new Error(msg),{code:'unsupported'});
  function plan(a,b,engine='auto'){
    const nano=E.nanoAllowed(a,b);
    if(a===b)return ['copy'];
    if(engine==='nano')return nano?['nano']:[];
    if(engine==='native'||engine==='translator')return ['native'];
    if(!nano)return ['native'];
    if(preferred.has(E.key(a,b)))return ['nano','native'];
    return ['native','nano'];
  }
  async function translate(job,text,progress=()=>{}){
    let a=R.canonical(job.source||'auto'),b=R.canonical(job.target);
    if(!a||!b||b==='auto')throw unsupported('暂不支持所选语言，请检查插件的语言代码。');
    const body=text.replace(/<[^>]{1,160}>|\{[\w.:~-]+\}/g,'');
    const fixed=!/\p{L}/u.test(body) || /^\s*https?:\/\/\S+\s*$/i.test(body);
    if(a==='auto'&&!fixed)a=await R.detect(body);
    if(!a)throw unsupported('无法确认原文语言。请在插件中指定源语言，或在翻译页启用自动识别。');
    const options=fixed?['copy']:plan(a,b,job.engine);
    if(!options.length)throw unsupported('该语言组合超出本服务的 Gemini Nano 范围，请选择自动模式。');
    const errors=[];
    for(const engine of options){
      if(job.expires && Date.now()>job.expires-350)throw Error('请求等待时间过长，请减少每批段数。');
      progress({a,b,engine});
      try{
        let out=text;
        if(engine==='nano'){
          if(await E.nanoStatus()!=='available')throw Error('本机 Gemini Nano 未就绪。');
          out=await E.nano(a,b,text);
        }
        if(engine==='native'){
          const state=await E.status(a,b);
          if(state==='unavailable')throw Error('Chrome 不提供该翻译方向。');
          if(state!=='available' && !navigator.userActivation.isActive){
            // Chrome may hide an installed pack until this origin has used it.
            // A create without user activation cannot download an absent pack.
            try{await E.prepare(a,b,undefined,4500)}
            catch{throw Error('请点击「准备此方向」启用'+R.label(a)+' → '+R.label(b)+'。')}
          }
          out=await E.native(a,b,text);
        }
        if(engine!=='copy'&&!E.valid(text,out))throw Error('译文为空或占位符有变化。');
        if(engine!=='copy')out=(text.match(/^\s*/u)?.[0]||'')+out.trim()+(text.match(/\s*$/u)?.[0]||'');
        return {row:{detected_source_lang:external(a),text:out},engine,a,b,fallback:errors.join(' ')};
      }catch(err){
        let reason=err.name==='NotAllowedError'?'需要手动准备语言包。':err.name==='TimeoutError'?'翻译超时。':err.name==='NotSupportedError'?'模型或语言包尚不可用。':err.name==='Error'?err.message:'本机处理失败。';
        errors.push(title(engine)+' · '+reason);
      }
    }
    throw Error(errors.join(' '));
  }
  globalThis.Policy=Object.freeze({describe,title,plan,translate});
})();
