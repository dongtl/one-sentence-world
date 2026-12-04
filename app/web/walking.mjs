// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Scheduling only. The caller applies the engine transition, paints, and saves.
export function createWalkController({step,onState=()=>{},onError=()=>{},schedule=setTimeout,clear=clearTimeout,delay=110}){
  let token=0,timer,playing=false,disposed=false;
  function state(value){if(playing!==value){playing=value;onState(value)}}
  function cancel(){token++;if(timer!==undefined)clear(timer);timer=undefined;state(false)}
  function play(actions){
    cancel();if(disposed||!actions.length)return false;
    const id=token,path=[...actions];let cursor=0;state(true);
    function next(){
      if(disposed||id!==token)return;timer=undefined;
      try{const proceed=step(path[cursor++]);if(id!==token)return;
        if(proceed===false||cursor===path.length){state(false);return;}
        timer=schedule(next,typeof delay==='function'?delay():delay);
      }catch(error){cancel();onError(error)}
    }
    next();return true;
  }
  return {play,cancel,active:()=>playing,dispose(){cancel();disposed=true}};
}
