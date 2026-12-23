// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,findPlayableSolution,replay,restoreFact,testConditions} from '../app/game/engine.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {directorTarget,nextKiln} from '../app/game/director.mjs';
import {reviewPuzzle,readPuzzleHistory} from '../app/game/puzzle-quality.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {depotRun,tramRun,gardenRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {transitionCues} from '../app/web/audio.mjs';

const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('invalid save')}).run;
const finish=r=>({...r,current:replay(r.room,findPlayableSolution(r.room,r.startFact).actions,r.startFact).state});
const depot=finish(depotRun()),row=depot.puzzleHistory[0],tram=tramRun();
function exit(power=0,history=tram.puzzleHistory){
  // The paired exit just crossed a canal. Its device jobs include routing.
  const crossed={...row,family:'crossing',profile:power<2?'resource+spatial':'resource+spatial+timed'};
  return {...depot,index:96,puzzleHistory:[...history,crossed],
    current:{...depot.current,values:{...depot.current.values,power}}};
}
function request(run,mode='auto'){
  return {protocolVersion:2,qualityVersion:1,index:run.index+1,seed:run.seed,
    remembered:captureFact(run.room,run.current,'resource_power'),director:{version:1,mode},generationMode:'offline'};
}
function target(run,mode='auto'){
  const req=request(run,mode);
  return directorTarget({...req,history:choiceHistory(run,req.remembered,mode)});
}
async function follow(run){
  let body;
  const {nextRun,level}=await advanceRun(run,request(run),{generateOffline:b=>{body=b;return generateRoom(b)}});
  assert.equal(level.impact.type,'required');
  return {next:nextRun,level,body};
}
test('alternate only verified automatic sprints and honor both sides of the 20-room cutoff',async()=>{
  const legacy=structuredClone(tram);
  delete legacy.verification.quality.sprint;
  delete legacy.puzzleHistory[0].sprint;
  assert.equal(reload(legacy).puzzleHistory.at(-1).sprint,true);
  const sprint=tram.puzzleHistory.at(-1),garden=gardenRun().puzzleHistory.at(-1);
  assert.equal(sprint.sprint,true);
  const past=(r,n)=>[r,...Array(n-1).fill(row)];
  assert.equal(nextKiln(past(garden,20)),true);
  assert.equal(nextKiln(past(garden,21)),false);
  assert.equal(target(exit(0,past(sprint,19))).useBells,true);
  assert.equal(target(exit(0,past(sprint,20))).useBells,undefined);
  assert.equal(target(exit(),'timed').useBells,undefined);
  assert.equal(target(exit(0,[])).useBells,undefined);
  const {next}=await follow(exit());
  assert.equal(next.room.title,'双钟合奏');
  assert.equal(next.puzzleHistory.at(-1).bells,true);
  assert.equal(target(exit(0,reload(next).puzzleHistory)).useBells,undefined);
  assert.equal(readPuzzleHistory([{...sprint,sprint:false,bells:true}])[0].bells,undefined);
});

function wait(room,current,n){
  assert(n>=0,'clock too short');
  while(n--)current=advance(room,current,{type:'wait'}).state;
  return current;
}
function strike(run,current,index,beat){
  const {room}=run,device=room.objects[index-1];
  current=planWalk(room,current,device.at,true).arrival;
  current=wait(room,current,current.values[room.timers[0]]-beat);
  const action={type:'interact',id:device.id},step=advance(room,current,action);
  assert(step.changed,'cannot strike '+index+' at '+beat);
  assert.deepEqual(transitionCues(room,current,action,step),[index===4?'bell-water':'bell-power']);
  return step.state;
}
test('all charge levels give both rewards in both orders and a real carried music box',async()=>{
  for(const power of [0,1,2,3]){
    const {next,level}=await follow(exit(power)),{room,current,startFact}=next;
    const q=level.quality,proof=q.bells;
    assert(proof&&q.sprint&&q.decisions>=2&&q.minInteractions>=5);
    assert.deepEqual(missingEnglish(room),[]);
    assert.equal(current.values.power,power);
    const [source,,,box]=room.objects.slice(2);
    for(const first of [4,5])for(const blue of [proof.high,proof.low]){
      const beats={4:blue,5:proof.high+proof.low-blue};
      let s=walkDevices(room,current,[source]);
      s=strike(next,s,first,beats[first]);
      assert(!testConditions(room.exit.when,s.values));
      s=strike(next,walkDevices(room,s,[source]),9-first,beats[9-first]);
      assert(!testConditions(room.exit.when,s.values));
      s=walkDevices(room,s,[box]);
      assert(testConditions(room.exit.when,s.values));
      const won=walkToExit(room,s);
      assert(won.won);
      assert.deepEqual([won.values.water,won.values.power],blue===proof.high?[3,1]:[1,3]);
      const fact=listMemoryFacts(room,won).find(f=>f.definition.property==='duet');
      assert.equal(fact.value,1);
      const cold=restoreFact(room,s,fact);
      assert(!testConditions(room.exit.when,cold.values));
      assert.deepEqual(fact.subject.recipe,room.assets[box.kind]);
      if(!power&&first===4&&blue===proof.high){
        const {nextRun}=await advanceRun({...next,current:won},{...request(next),remembered:fact},
          {generateOffline:b=>generateRoom(b)});
        assert.equal(nextRun.startFact.definition.property,'duet');
        assert(finish(nextRun).current.won);
      }
    }
    assert(!replay(room,level.solution).state.won);
  }
});

test('the isolated example, original music box and bounded diagnostics keep both readings',async()=>{
  const {bellsRun}=await import('../app/web/offline-demo.mjs');
  const r=reload(bellsRun()),q=r.verification.quality;
  assert.equal(r.current.turn,0);
  assert(q.bells&&q.sprint);
  const box=r.room.objects[5],recipe=r.room.assets[box.kind];
  assert.equal(recipe.role,'other');
  assert.notDeepEqual(recipe.idle,recipe.active);
  const {projectGenerationRecord}=await import('../app/game/diagnostic-data.mjs');
  const trace=projectGenerationRecord({target:{useBells:true},quality:{bells:{...q.bells,extra:'untrusted'}}});
  assert.equal(trace.target.useBells,true);
  assert.deepEqual(trace.quality.bells,q.bells);
  assert(finish(r).current.won);
});

test('the simulated designer gets a specific contract only for a repeated sprint',async()=>{
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  for(const [r,expected] of [[exit(),true],[exit(0,[]),false]]){
    let prompt;
    const provider=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
      prompt=JSON.parse(init.body).messages[0].content;
      return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
    });
    await provider.planPuzzle({...request(r),target:target(r)});
    assert.equal(prompt.includes('complementary beats'),expected);
    if(expected)assert.match(prompt,/duet/);
  }
});

test('a fake reward cannot pass generation, remote revalidation or restored guides',async()=>{
  const run=exit(),{body,level,next}=await follow(run);
  const design=structuredClone(level.design);
  design.devices[3].actions[0].set.power=3;
  const {room,brief}=compilePuzzle(design,body);
  const checked=checkDraft({...room,assets:level.room.assets},body.remembered,body.recent,
    {protocolVersion:2,plan:{technique:'generated',requireMemory:true},library:body.library});
  assert.throws(()=>reviewPuzzle(checked.room,body.remembered,checked.solution,{target:target(run)}),/双钟/);
  let calls=0;
  const result=await generateRoom({...body,generationMode:'ai'},{provider:{modelName:'mock',
    async planPuzzle(ctx){
      assert(ctx.target.useBells);
      if(calls)assert.match(ctx.feedback,/双钟/);
      return ++calls===1?design:level.design;
    },async draw({id}){return level.room.assets[id]}}});
  assert.equal(calls,2);
  assert.equal(result.source,'model',JSON.stringify(result.attempts));
  const req={...request(run),generationMode:'ai'};
  const remote=async reply=>advanceRun(run,req,{generateRemote:async()=>reply,generateOffline:async()=>level});
  assert.equal((await remote({...result,...checked,brief,design})).level.source,'offline');
  assert.equal((await remote(result)).level.source,'model');
  const edit=structuredClone(next);
  delete edit.verification.quality.bells;
  delete edit.verification.quality.sprint;
  assert.deepEqual(reload(edit).verification.quality.bells,level.quality.bells);
  const fake=reload({...edit,room:checked.room});
  assert(!fake.verification.quality.bells&&!fake.puzzleHistory.at(-1).sprint);
});

test('all ready times, paid retries and off-path beats are checked even with one playable recording',async()=>{
  const run=exit(),{body,level}=await follow(run),{clock,blue,high,low,done,wound}=level.quality.bells;
  const checked=room=>reviewPuzzle(room,body.remembered,findPlayableSolution(room,body.remembered).actions,{target:target(run)});
  for(const mutate of [
    room=>{room.objects[2].actions[1].add.water=-1;},
    room=>{room.objects[3].actions[0].set[blue]=low;},
    room=>{room.objects[3].actions[0].when.find(([id])=>id===clock)[1]='>=';},
    room=>{room.objects[5].actions[2].set[blue]=high;},
    room=>{room.exit.when=[[done,'=',1]];},
    room=>{room.objects[2].actions[2].when.push([wound,'=',0]);}
  ]){
    const room=structuredClone(level.room);mutate(room);
    assert.throws(()=>checked(room),/计时送达|双钟/);
  }
});

test('offsets keep every generated music box inside its stamp',async()=>{
  const {semanticRecipe}=await import('../app/game/semantic-art.mjs');
  const {validateAssetLibrary}=await import('../app/game/schema.mjs');
  for(let seed=0;seed<100;seed++){
    const box=semanticRecipe('box',{role:'other',description:'双钟八音盒。'},{index:99,seed});
    validateAssetLibrary({box});
  }
});

test('all sampled bell placements clear the battery and both beats fit from the conductor',async()=>{
  const {bellsPuzzle}=await import('../app/game/puzzle-bells.mjs');
  const remembered=request(exit()).remembered;
  for(let seed=1;seed<=64;seed++){
    const c={seed,remembered,index:96},program=bellsPuzzle(c);
    const {room}=compilePuzzle(program,c);
    const at={x:2,y:1,turn:0,won:false,values:Object.fromEntries(Object.entries(room.fields).map(([k,v])=>[k,v.start]))};
    for(const o of room.objects.slice(3,5))
      assert(planWalk(room,at,o.at,true).actions.length<=program.fields.clock.max-program.fields.blue.max);
  }
});

test('the catalogue explains the wait before walking and names the correct beat after arrival',async()=>{
  const {bellsRun}=await import('../app/web/offline-demo.mjs');
  const {bellStatus}=await import('../app/web/bells-guide.mjs');
  const r=bellsRun(),{room}=r,p=r.verification.quality.bells;
  const [source,left,right]=room.objects.slice(2);
  r.current=walkDevices(room,r.current,[source]);
  const approach=planWalk(room,r.current,left.at,true),n=approach.arrival.values[p.clock]-p.high;
  assert(n>0);
  assert.equal(bellStatus(r,left.id,true,approach),'Wait '+n+' on arrival');
  r.current=strike(r,r.current,4,p.high);
  assert.equal(bellStatus(r,left.id,false),'已录 '+p.high+' 拍');
  assert.equal(bellStatus(r,right.id,true),'Start at #3');
  r.current=walkDevices(room,r.current,[source]);
  const last=planWalk(room,r.current,right.at,true);
  r.current=wait(room,last.arrival,last.arrival.values[p.clock]-p.low);
  assert.equal(bellStatus(r,right.id,true),'Ring at '+p.low);
  r.current=wait(room,r.current,1);
  assert.equal(bellStatus(r,right.id,true),'Late · Retry #3');
});

test('reconstruct only reachable bell saves, retaining the room and valid undo without trusting cached proof',async()=>{
  const {bellsRun}=await import('../app/web/offline-demo.mjs');
  const {translate}=await import('../app/game/i18n.mjs');
  const r=bellsRun(),won=finish(r),{room,current}=r,b=r.verification.quality.bells;
  const before=walkDevices(room,current,[room.objects[2]]);
  const note=strike(r,before,4,b.high);
  const fake={...won.current,values:{...won.current.values,[b.blue]:0,[b.gold]:0,power:3,water:3}};
  const beside={...fake,won:false,x:room.exit.at[0]-1,turn:fake.turn-1};
  const recover=bad=>{
    const raw=JSON.stringify(bad);
    const result=loadSavedRun({getItem:()=>raw},{greenhouse:seedlingRun().room,
      freshRun:()=>assert.fail('must preserve this room')});
    assert.equal(result.run.current.won,false);
    assert.equal(result.run.index,r.index);
    assert.equal(result.run.room.id,room.id);
    assert(result.needsBackup&&result.warning);
    assert.equal(result.originalRaw,raw);
    assert.match(translate(result.warning,'en'),/restored|recovered/i);
    return result.run;
  };
  const corrected=recover({...r,current:fake,undoHistory:[before,note,beside]});
  assert.deepEqual(corrected.current,note);
  assert.deepEqual(corrected.undoHistory,[before]);
  assert.deepEqual(corrected.verification.quality.bells,b);
  const restart=recover({...r,current:beside,verification:null,undoHistory:[]});
  assert.deepEqual(restart.current,current);
  const safe=reload({...won,undoHistory:[note,beside]});
  assert.deepEqual(safe.current,won.current);
  assert.deepEqual(safe.undoHistory,[note]);
  assert.deepEqual(safe.verification.quality.bells,b);
});

test('the simulated designer can compile the exact conductor and bell sites supplied on both attempts',async()=>{
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  const {bellsPuzzle}=await import('../app/game/puzzle-bells.mjs');
  const run=exit(2),req=request(run),contract=target(run),sites=[];
  let guide;
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    guide=JSON.parse(JSON.parse(init.body).messages.at(-1).content).programGuide;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const attempt of [0,1]){
    await provider.planPuzzle({...req,target:contract,attempt,previous:attempt?{layout:'ford'}:null});
    assert.equal(guide.floorPlan.layout,'open');
    assert.deepEqual(guide.deviceSlots,guide.floorPlan.deviceSlots);
    assert.deepEqual(guide.deviceSlots[0],[1,1]);
    for(const at of guide.deviceSlots)assert(!guide.reservedFloor.some(p=>String(at)===String(p)));
    const design=bellsPuzzle(req);
    design.devices.forEach((d,i)=>{d.at=guide.deviceSlots[i]});
    const {room}=compilePuzzle(design,req);
    assert.deepEqual(room.grid,guide.floorPlan.grid);
    const solution=findPlayableSolution(room,req.remembered);
    assert(reviewPuzzle(room,req.remembered,solution.actions,{target:contract}).bells);
    sites.push(guide.deviceSlots);
  }
  assert.deepEqual(...sites);
});

test('only an assigned duet can use the duet property and manual timed saves never gain an automatic history',async()=>{
  const {next,body,level}=await follow(exit()),ordinary=target(exit(0,[])),manual=target(exit(),'timed');
  assert.equal(ordinary.reserve,'sprint');
  for(const other of [ordinary,manual]){
    assert.throws(()=>reviewPuzzle(next.room,body.remembered,level.solution,{target:other}),/双钟/);
  }
  const attempt=structuredClone(next);
  delete attempt.verification.reserve;
  attempt.verification.director={version:1,mode:'timed'};
  for(const cached of [true,false]){
    if(!cached){
      delete attempt.verification.quality.sprint;
      delete attempt.verification.quality.bells;
    }
    const restored=reload(attempt);
    assert(!restored.verification.quality.sprint&&!restored.verification.quality.bells);
    assert(!restored.puzzleHistory.at(-1).sprint);
    assert.deepEqual(restored.current,attempt.current);
  }
});

test('the tool row never offers a late hit or conceals an erase on arrival',async()=>{
  const {bellsRun}=await import('../app/web/offline-demo.mjs');
  const {bellView,bellStatus}=await import('../app/web/bells-guide.mjs');
  const {deviceRoutes}=await import('../app/game/navigation.mjs');
  const r=bellsRun(),{room}=r,p=r.verification.quality.bells;
  const [start,blue,,box]=room.objects.slice(2);
  const sent=walkDevices(room,r.current,[start]);
  r.current=wait(room,sent,p.length-p.low);
  const row=()=>{
    const routes=deviceRoutes(room,r.current);
    return bellView(r,true,blue.id,routes.get(blue.id),routes);
  };
  assert.deepEqual(row().ready.slice(1,3),[false,false]);
  const second=walkDevices(room,strike(r,sent,4,p.high),[start]);
  r.current=wait(room,second,p.length-1);
  const routes=deviceRoutes(room,r.current);
  assert.equal(routes.get(box.id).arrival.values[p.clock],0);
  assert.equal(bellStatus(r,box.id,true,routes.get(box.id)),'Erase note');
  assert.equal(row().labels[3],'Erase');
  assert.equal(row().ready[3],true);
});

test('a miss keeps the first note, a wrong beat is blocked and erasing reopens both choices',async()=>{
  const {next,level}=await follow(exit()),{room,current}=next;
  const b=level.quality.bells;
  assert(b);
  const [source,,gold,box]=room.objects.slice(2);
  const dispatch=s=>walkDevices(room,s,[source]);
  const expire=s=>wait(room,s,s.values[room.timers[0]]);
  const sent=dispatch(current);
  assert.deepEqual(dispatch(expire(sent)).values,sent.values);
  const noted=strike(next,sent,4,b.low);
  const second=dispatch(noted);
  const beside=planWalk(room,second,gold.at,true).arrival;
  const late=wait(room,beside,beside.values[room.timers[0]]-b.low);
  assert(!advance(room,late,{type:'interact',id:gold.id}).changed);
  const missed=expire(late);
  assert.deepEqual(missed.values,noted.values);
  const edited=structuredClone({...next,current:missed});
  edited.verification.quality.bells.high=99;
  const saved=reload(edited);
  assert.deepEqual(saved.verification.quality.bells,b);
  assert.deepEqual(dispatch(saved.current).values,second.values);
  const cleared=walkDevices(room,saved.current,[box]);
  assert.deepEqual(dispatch(cleared).values,sent.values);
  assert(strike(next,dispatch(cleared),5,b.low));
});
