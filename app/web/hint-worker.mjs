// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {hintFor} from '../game/assistance.mjs';
self.addEventListener('message',event=>{
  try{const {room,state,locale,level}=event.data;self.postMessage({hint:hintFor(room,state,{locale,level})})}
  catch{self.postMessage({error:'Hint search failed'})}
});
