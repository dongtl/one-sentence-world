// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle} from './puzzle-program.mjs';
import {makeState} from './engine.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';
import {harborTarget} from './harbors.mjs';

function returnCost(room,start,field){
  const [water,power,signal,lift,test,sign]=room.objects.filter(o=>o.actions.length);
  const home=field==='water';
  const first=home?lift:test,last=home?test:lift;
  const switchFirst=start.values[signal.stateField]!==Number(!home);
  const departure=[home?water:power,...(switchFirst?[signal]:[]),first];
  const choice=walkDevices(room,start,departure);
  if(!choice)return;
  const quick=walkToExit(room,walkDevices(room,choice,[last,sign]));
  const full=walkToExit(room,walkDevices(room,choice,[signal,last,sign]));
  if(quick?.won&&full?.won&&quick.values[field]===2&&full.values[field]===3)return full.turn-quick.turn;
}

function* placements([a,b,c,d,e,f]){
  // Original assignment first. Keep the boats on the near bank and
  // consider only inland switches. The occupied tiles never change.
  for(const near of [[a,b,c],[a,c,b],[b,c,a]]){
    if(near[2][0]>2)continue;
    for(const far of [[d,e,f],[e,d,f],[d,f,e],[f,d,e],[e,f,d],[f,e,d]])yield [...near,...far];
  }
}

// Try at most 18 arrangements on the existing floor, before any move.
// This preference never replaces the ordinary solver or prices in the UI.
export function placeFerryJobs(program,context){
  const {seed,index,remembered}=context;
  const water=harborTarget(seed,index+1,'water');
  if(!water)return program;
  const power=harborTarget(seed,index+1,'power');
  const {room}=compilePuzzle(program,context);
  const stations=room.objects.filter(o=>o.actions.length);
  const start=makeState(room,remembered);
  let best,score=-Infinity;
  for(const sites of placements(program.devices.map(d=>d.at))){
    stations.forEach((device,i)=>device.at=sites[i]);
    const w=returnCost(room,start,'water'),p=returnCost(room,start,'power');
    // A nearest-side walk can send the direct route around a wall.
    // Paying a unit must still save time in the ferry room on both boats.
    if(!(w>0&&p>0))continue;
    const margin=water.port==='near'?Math.min(w-water.min,power.min-p):Math.min(p-power.min,water.min-w);
    if(margin>score){
      best=sites;
      score=margin;
      if(score>0)break;
    }
  }
  if(!best)throw new Error('没有找到两艘船都能付费节省路程的工位布局。');
  return {...program,devices:program.devices.map((device,i)=>({...device,at:best[i]}))};
}
