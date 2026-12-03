// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// The browser owns the worker and its validator. Server output is never trusted.
// Keep generation AND independent rechecking off the UI thread so cancel and
// audio remain responsive during disconnected recovery or a large state search.
export function advanceInWorker(run,request,{generateRemote,onProgress,signal}={}){
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    let worker,settled=false;
    const finish=(error,result)=>{
      if(settled)return;settled=true;signal?.removeEventListener('abort',abort);worker?.terminate();
      error?reject(error):resolve(result);
    };
    const abort=()=>finish(signal.reason??new DOMException('Generation canceled','AbortError'));
    try{
      worker=new Worker(new URL('./generation-worker.mjs',import.meta.url),{type:'module'});
      signal?.addEventListener('abort',abort,{once:true});
      worker.addEventListener('error',event=>{event.preventDefault();finish(new Error('本地生成任务未能完成，本关进度仍保留。'))});
      worker.addEventListener('message',async event=>{
        if(settled)return;
        const message=event.data;
        try{
          if(message.type==='progress')onProgress?.(message.event);
          else if(message.type==='remote'){
            try{const level=await generateRemote(message.body,onProgress);if(!settled)worker.postMessage({type:'remote-result',level})}
            catch(error){if(!settled)worker.postMessage({type:'remote-error',error:{name:error.name,message:String(error.message).slice(0,900)}})}
          }else if(message.type==='result'){signal?.throwIfAborted();finish(null,message.result)}
          else if(message.type==='error')finish(Object.assign(new Error(message.error.message),{name:message.error.name}));
        }catch(error){finish(error)}
      });
      worker.postMessage({type:'start',run,request});
    }catch(error){finish(error)}
  });
}
