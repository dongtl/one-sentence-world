// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compareFerry} from './ferry-tradeoff.mjs';

self.addEventListener('message',async({data})=>{
  try{
    self.postMessage(await compareFerry(data));
  }catch{
    self.postMessage(null);
  }
},{once:true});
