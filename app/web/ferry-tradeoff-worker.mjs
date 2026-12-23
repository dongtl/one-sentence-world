// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compareFerry} from './ferry-tradeoff.mjs';

self.addEventListener('message',async({data})=>{
  try{
    const local=prices=>self.postMessage({type:'local',prices});
    self.postMessage(await compareFerry(data,undefined,local));
  }catch{
    self.postMessage(null);
  }
},{once:true});
