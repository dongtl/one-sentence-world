// Copyright Dong. A fake scheduler makes cancellation races reproducible.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,makeState} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {rememberCommand,undoCommand} from '../app/web/undo.mjs';
const {createWalkController}=await import('../app/web/walking.mjs').catch(()=>({}));
function clock(){let id=0;const tasks=new Map(),delays=[];return {tasks,delays,schedule(fn,ms){tasks.set(++id,fn);delays.push(ms);return id},clear(key){tasks.delete(key)},tick(){const [key,fn]=tasks.entries().next().value??[];if(fn){tasks.delete(key);fn()}}};}
test('walking commits one actual timer tick at a time and one undo for a completed prefix',()=>{
  const room={...greenhouse,fields:{...greenhouse.fields,clock:{start:9,max:9}},timers:['clock']};
  const run={room,current:makeState(room),undoHistory:[]},before=structuredClone(run.current),saved=[],timer=clock();let first=true;
  const walker=createWalkController({...timer,step(action){const result=advance(room,run.current,action);run.current=result.state;if(first){rememberCommand(run,before);first=false}saved.push(structuredClone(run));return result.changed&&!run.current.won}});
  const moves=[{type:'move',dx:1,dy:0},{type:'move',dx:1,dy:0},{type:'move',dx:1,dy:0}];
  walker.play(moves);assert.equal(saved.length,1);assert.equal(run.current.turn,1);assert.equal(run.current.values.clock,8);assert(walker.active());
  timer.tick();assert.equal(saved.length,2);assert.equal(run.current.values.clock,7);assert.equal(run.undoHistory.length,1);
  const stale=[...timer.tasks.values()][0];walker.cancel();stale();assert.equal(saved.length,2);assert.equal(walker.active(),false);
  const reloaded=structuredClone(saved.at(-1));assert(undoCommand(reloaded));assert.deepEqual(reloaded.current,before);
});
test('cancelling or replacing a walk invalidates callbacks even if already queued',()=>{
  const timer=clock(),seen=[],states=[];const walker=createWalkController({...timer,step:a=>seen.push(a),onState:active=>states.push(active)});
  walker.play(['a','b']);const stale=[...timer.tasks.values()][0];walker.play(['c','d']);stale();assert.deepEqual(seen,['a','c']);timer.tick();assert.deepEqual(seen,['a','c','d']);assert.equal(walker.active(),false);assert.equal(timer.tasks.size,0);assert.equal(states.at(-1),false);
});
test('reduced motion still yields between logical steps, so stop and persistence remain possible',()=>{
  const timer=clock(),seen=[];const walker=createWalkController({...timer,delay:()=>0,step:a=>seen.push(a)});walker.play([1,2,3]);assert.deepEqual(seen,[1]);assert.deepEqual(timer.delays,[0]);walker.cancel();timer.tick();assert.deepEqual(seen,[1]);walker.dispose();assert.equal(walker.play([4]),false);
});
test('blocked steps and thrown errors release walking state without applying later commands',()=>{
  for(const fail of [()=>false,()=>{throw Error('invalid step')}]){const timer=clock(),states=[],errors=[];const walker=createWalkController({...timer,step:fail,onState:s=>states.push(s),onError:e=>errors.push(e.message)});walker.play([1,2]);assert.equal(walker.active(),false);assert.equal(timer.tasks.size,0);assert.equal(states.at(-1),false);if(errors.length)assert.deepEqual(errors,['invalid step']);}
});
