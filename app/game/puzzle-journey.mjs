// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {gardenPuzzle} from './puzzle-garden.mjs';
import {synthesizeResetPuzzle} from './puzzle-reset.mjs';
import {recoveryCrossing,synthesizeCrossingPuzzle} from './puzzle-crossing.mjs';
import {lastDeviceCrossing} from './puzzle-convoy.mjs';
import {synthesizeRoutingPuzzle} from './puzzle-routing.mjs';
import {balancePuzzle,scaleTitle} from './puzzle-balance.mjs';
import {loomPuzzle,loomTitle} from './puzzle-loom.mjs';
import {pressPuzzle} from './puzzle-press.mjs';

const jobs={
  seed:['用 3 号装置换电育苗。','Trade at #3 to sprout a seed. '],
  reservoir:['在 3 号蓄能。','Store reserves at #3. '],
  sluice:['用 3 号连通水道。','Open the canal at #3. '],
  press:['3 号装置接上了压机。','Device #3 powers the press. '],
  loom:['3 号装置接上了织机。','Device #3 powers the loom. '],
  incident_mirror:['3 号装置接上了入射镜。','Device #3 powers the incident mirror. '],
  winch:['','']
};

// Prefer a workshop the player has not seen recently. All have a
// reversible choice. None of the titles are used to verify a design.
function workshop(context){
  const {seed,index,attempt=0,history}=context;
  const titles=history.map(row=>row.title);
  const recipes=[
    [loomTitle.en,()=>loomPuzzle(context)],
    ['Two-stroke depot',()=>pressPuzzle(context)],
    [scaleTitle.en,()=>balancePuzzle({...context,target:{deviceRoute:'tune'}})],
    ['Prism return room',()=>synthesizeRoutingPuzzle(context)]
  ];
  if(attempt<recipes.length){
    const offset=(seed+index)%recipes.length;
    const order=[...recipes.slice(offset),...recipes.slice(0,offset)];
    order.sort(([a],[b])=>titles.lastIndexOf(a)-titles.lastIndexOf(b));
    return order[attempt][1]();
  }
  // Vary the gear, initial pattern and mirror costs within the same job.
  const n=Math.floor(attempt/3);
  if(attempt%3===1)return loomPuzzle({...context,seed:seed+n});
  if(attempt%3===2&&attempt<9)return balancePuzzle({...context,seed:seed+2,target:{deviceRoute:'tune'}});
  return synthesizeRoutingPuzzle({...context,attempt:n});
}

function reserves(context){
  const {seed,index,history,target,attempt=0}=context;
  const last=target.journey==='spatial'?lastDeviceCrossing(history):
    history.findLast(row=>row.profile.split('+').includes(target.journey));
  const switchFirst=last?!last.profile.includes('routing'):(seed+index)%2===0;
  const pack=(attempt+(switchFirst?1:0)+((seed+index)%3===0?2:0))%4;
  const tags=[...target.tags];
  if(pack&1)tags.push('routing');
  if(pack&2)tags.push('exchange');
  if(attempt>=16&&attempt<48)tags.push('timed');
  // Use separate attempts for prices and secondary rules. Otherwise
  // parity locks the same material to the same switch on every retry.
  const trial={...context,target:{...target,tags},attempt:Math.floor(attempt/4)};
  if(target.journey==='spatial'&&context.director?.mode==='auto'&&
    attempt<16&&tags.includes('exchange')&&!tags.includes('timed')){
    const recall=Boolean(target.tier>=3&&last&&target.minInteractions>=4);
    return recoveryCrossing(trial,recall);
  }
  return target.journey==='reset'?synthesizeResetPuzzle(trial):synthesizeCrossingPuzzle(trial);
}

export function journeyPuzzle(context,place){
  const program=context.target.journey==='routing'?workshop(context):
    context.target.journey==='exchange'?gardenPuzzle(context):reserves(context);
  // Reserve sites before binding the apparatus. Its real location [1,1],
  // original artwork, state binding and label come from the compiler.
  const draft=place(program,context);
  const i=draft.devices.findIndex(d=>d.actions.some(a=>a.when.some(([id])=>id==='memory')));
  if(i<0)throw Error('Missing device job');
  const [{key,hint,actions}]=draft.devices.splice(i,1);
  draft.devices.unshift({kind:'memory',key,hint,actions});
  const [zh,en]=jobs[key];
  draft.intro={zh:zh+draft.intro.zh,en:en+draft.intro.en};
  return draft;
}
