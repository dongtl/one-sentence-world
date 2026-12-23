// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {findSolution,replay} from './engine.mjs';
import {captureFact} from './facts.mjs';

// Reset drops position, timers and all other progress. Each saved resource
// therefore defines its entire starting state. A timeout offers no preview.
export function resetOutcomes(room,state,{maxStates=2400}={}){
  if(state.won||state.values.water===room.fields.water.start||state.values.power===room.fields.power.start)return null;
  const outcomes={},visits={};
  for(const field of ['water','power']){
    const fact=captureFact(room,state,'resource_'+field);
    const result=findSolution(room,fact,{maxStates});
    if(result.status!=='solved')return null;
    const finish=replay(room,result.actions,fact);
    if(!finish.valid||!finish.state.won)return null;
    visits[field]=result.actions.filter(action=>action.type==='interact').map(action=>action.id);
    const {water,power}=finish.state.values;
    outcomes[field]={interactions:visits[field].length,water,power};
  }
  const {water,power}=outcomes;
  if(!water.interactions||!power.interactions||
    (water.interactions===power.interactions&&visits.water.every((id,i)=>id===visits.power[i])))return null;
  if((water.water-power.water)*(water.power-power.power)>=0)return null;
  return outcomes;
}
