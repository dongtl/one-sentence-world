// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {validateRoom,validateCarriedFact} from '../game/schema.mjs';
import {readPuzzleHistory} from '../game/puzzle-quality.mjs';
import {readState} from '../game/state.mjs';
const pick=(data,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(data??{},key)).map(key=>[key,data[key]]));
const clean=(value,depth=0)=>{
  if(depth>16)return null;
  if(typeof value==='string')return value.slice(0,5200);
  if(Array.isArray(value))return value.slice(0,200).map(item=>clean(item,depth+1));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).slice(0,128)
    .filter(([key])=>!['__proto__','constructor','prototype','env','settings','headers','authorization','credentials','password','api_key'].includes(key.toLowerCase()))
    .map(([key,item])=>[key,clean(item,depth+1)]));
  return value;
};
export function buildRunDiagnostic(run){
  const room=validateRoom(run.room),verification=run.verification;
  return {diagnosticVersion:1,qualityVersion:verification?.qualityVersion??0,index:run.index,seed:run.seed,
    room,current:readState(room,run.current),startFact:run.startFact?validateCarriedFact(run.startFact):null,
    history:readPuzzleHistory(run.puzzleHistory),verification:verification?clean(pick(verification,
      ['source','provenance','qualityVersion','quality','brief','design','impact','factProof','assetProof','diagnosticId','diagnosticSaved','attempts','collaboration'])):null};
}
