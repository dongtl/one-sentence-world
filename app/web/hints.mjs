// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Hints never run the state search on the input/render thread.
export function hintInWorker(room,state,{locale='zh-CN',level=1,signal,WorkerClass=globalThis.Worker}={}){
  return new Promise((resolve,reject)=>{
    let worker,settled=false;
    const finish=(error,hint)=>{if(settled)return;settled=true;signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(hint)};
    const abort=()=>finish(signal.reason??new DOMException('Hint canceled','AbortError'));
    if(signal?.aborted){abort();return;}
    try{
      worker=new WorkerClass(new URL('./hint-worker.mjs',import.meta.url),{type:'module'});
      signal?.addEventListener('abort',abort,{once:true});
      worker.addEventListener('error',event=>{event.preventDefault?.();finish(new Error('Hint search failed'))});
      worker.addEventListener('message',event=>{
        if(typeof event.data?.hint?.text==='string')finish(null,event.data.hint);
        else finish(new Error('Hint search failed'));
      });
      worker.postMessage({room,state,locale,level});
    }catch(error){finish(error)}
  });
}
