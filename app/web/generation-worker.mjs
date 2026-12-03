// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advanceRun} from './progression.mjs';
import {generateRoom} from '../game/harness.mjs';
let started=false,remote;
const progress=event=>self.postMessage({type:'progress',event});
self.addEventListener('message',async({data})=>{
  if(data.type==='remote-result'){remote?.resolve(data.level);remote=null;return}
  if(data.type==='remote-error'){remote?.reject(Object.assign(new Error(data.error.message),{name:data.error.name}));remote=null;return}
  if(data.type!=='start'||started)return;started=true;
  try{
    const result=await advanceRun(data.run,data.request,{
      generateRemote:body=>new Promise((resolve,reject)=>{remote={resolve,reject};self.postMessage({type:'remote',body})}),
      generateOffline:(body,onProgress)=>generateRoom(body,{onProgress}),onProgress:progress
    });
    self.postMessage({type:'result',result});
  }catch(error){self.postMessage({type:'error',error:{name:error.name,message:String(error.message).slice(0,900)}})}
});
