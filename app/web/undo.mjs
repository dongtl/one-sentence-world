// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {readState} from '../game/state.mjs';

export function readUndo(room,input,current){
  if(!Array.isArray(input)||input.length>40)return [];
  const result=[];let last=-1;
  for(const raw of input){const state=readState(room,raw);
    if(!state||state.won||state.turn<=last||state.turn>=current.turn)return [];
    result.push(state);last=state.turn;
  }return result;
}
export function rememberCommand(run,before){
  if(before.turn>=run.current.turn)return false;
  run.undoHistory=[...readUndo(run.room,run.undoHistory??[],run.current),structuredClone(before)].slice(-40);
  return true;
}
export function undoCommand(run){
  const history=readUndo(run.room,run.undoHistory,run.current);if(!history.length)return false;
  run.current=history.pop();run.undoHistory=history;return true;
}
