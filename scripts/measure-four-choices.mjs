// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Compare the four real choices at each exit. Never read player data.
import assert from 'node:assert/strict';
import {depotRun,echoRun,balanceRun} from '../app/web/offline-demo.mjs';
import {advanceRun,choiceHistory,pairedExit} from '../app/web/progression.mjs';
import {plateChart} from '../app/game/puzzle-plate.mjs';
import {shiftChart} from '../app/game/puzzle-shift.mjs';
import {convoyChart} from '../app/game/puzzle-convoy.mjs';
import {skyChart} from '../app/game/puzzle-sky.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {listMemoryFacts} from '../app/game/facts.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {generateRoom} from '../app/game/harness.mjs';

const totals={exits:0,rooms:0,titleClashes:0,visitClashes:0,mix:0,sprint:0,maxRejected:0};
function won(run,solution=findPlayableSolution(run.room,run.startFact).actions){
  const current=replay(run.room,solution,run.startFact).state;
  assert(current.won);
  return {...run,current};
}
async function play(run,remembered){
  let failures=[];
  try{
    const {level,nextRun}=await advanceRun(run,{protocolVersion:2,qualityVersion:1,index:run.index+1,
      seed:run.seed,remembered,director:{version:1,mode:'auto'},generationMode:'offline'},{
      generateOffline:request=>generateRoom(request,{onDiagnostic:r=>{failures=r.searchFailures}})
    });
    assert.equal(level.impact.type,'required');
    assert(!nextRun.puzzleHistory.some(row=>row.deviceChoice));
    assert(nextRun.puzzleHistory.length<=20);
    totals.maxRejected=Math.max(totals.maxRejected,failures.length);
    totals.rooms++;
    if(nextRun.verification.reserve)totals[nextRun.verification.reserve]++;
    return won(nextRun,level.solution);
  }catch(error){
    console.error(run.seed,run.index,remembered.definition.property,
      run.puzzleHistory.map(r=>[r.title,r.profile]),[...new Set(failures.map(f=>f.reason))].slice(0,10));
    throw error;
  }
}

for(const demo of [depotRun,balanceRun,echoRun]){
  let run=won(demo());
  for(let step=0;step<6;step++){
    const views=[],devices=[];
    for(const fact of listMemoryFacts(run.room,run.current)){
      const next=await play(run,fact);
      const {verification:{quality:q,factRoute},room}=next;
      if(fact.definition.type==='boolean'){
        assert(q.journey);
        assert.equal(room.objects[2].id,fact.definition.objectId);
        devices.push(next);
      }
      assert(factRoute);
      views.push({route:factRoute,mechanics:q.mechanics,title:room.title,pattern:q.pattern});
    }
    assert.equal(views.length,4);
    for(const key of ['route','mechanics'])
      assert.equal(new Set(views.map(row=>row[key])).size,4,run.room.title+' '+key);
    const clash=key=>views.slice(2).some(d=>views.slice(0,2).some(r=>d[key]===r[key]));
    totals.exits++;
    if(clash('title'))totals.titleClashes++;
    if(clash('pattern'))totals.visitClashes++;
    run=devices[step%2];
  }
}
assert.equal(totals.titleClashes,0);
assert(totals.sprint&&totals.mix);
console.log(JSON.stringify(totals));

// Repeatedly pick the same favorite whenever it is available. This also
// covers the exhausted flower introductions after the 20-room history fills.
if(process.argv.includes('--long')){
  for(const prefer of ['sprint','mix']){
    let run={...won(depotRun()),index:91};
    const before=totals[prefer];
    totals.maxRejected=0;
    const flights=[],plates=[],stores=[],crossings=[],manifests=new Set();
    let pairs=0;
    const recipes=[],patterns=new Set();
    const races=[],scores=new Set(),orders=new Set(),boosts=new Set();
    for(let n=0;n<45;n++){
      const offers=listMemoryFacts(run.room,run.current).map(f=>{
        const target=directorTarget({index:run.index+1,history:choiceHistory(run,f,'auto'),remembered:f,
          seed:run.seed,director:{version:1,mode:'auto'}});
        return {f,job:target.factRoute,special:target.reserve};
      });
      if(pairedExit(run)){
        assert.equal(new Set(offers.map(x=>x.job)).size,4,'Task overlap at '+run.index);
        pairs++;
      }
      const picked=offers.find(x=>x.special===prefer)??offers.filter(x=>x.f.definition.type==='boolean').at(n%2?-1:0);
      run=await play(run,picked.f);
        if(run.verification.quality.journey==='spatial'){
          const chart=convoyChart(run),q=run.verification.quality;
          assert(!q.resets&&run.room.water.length);
          assert.equal(run.room.objects[2].id,picked.f.definition.objectId);
          if(chart){
            assert.notEqual(crossings.at(-1),'convoy','Back-to-back convoys');
            assert(q.minInteractions>=5);
            manifests.add(JSON.stringify(chart.orders));
          }
          if(prefer==='sprint')assert(!/(.)\1\1/.test(q.pattern),'Three consecutive uses in crossing '+run.index);
          crossings.push(chart?'convoy':'other');
        }
      if(run.verification.quality.journey==='reset'){
        const chart=plateChart(run);
        assert(run.verification.quality.resetRequired);
        assert.equal(run.room.objects[2].id,picked.f.definition.objectId);
        if(chart){
          assert.notEqual(stores.at(-1),'plate','Repeated darkroom on storage jobs');
          plates.push([run.index,chart.order,chart.water,chart.power]);
        }
        stores.push(chart?'plate':'other');
      }
      if(run.room.memoryFacts.at(-1)?.property==='airlift'){
        const chart=skyChart(run);
        assert(chart&&run.verification.quality.raceWindows>0&&!run.verification.quality.productionChain);
        assert.equal(run.room.objects[2].id,picked.f.definition.objectId);
        flights.push({room:run.index,direct:chart.direct,dock:chart.dock,pattern:run.verification.quality.pattern});
      }
      if(run.verification.reserve==='sprint'){
        const q=run.verification.quality;
        assert(q.sprint);
        races.push(q.bells?'bells':'tram');
        if(q.bells)scores.add([q.bells.high,q.bells.low].join('+'));
        else if(prefer==='sprint'){
          const chart=shiftChart(run);
          assert(chart&&q.minInteractions===7,'Expected a coil tram at '+run.index);
          const high=chart.coils.map((k,i)=>run.current.values[k]===run.room.fields[k].max?chart.numbers[i]:0);
          boosts.add(high.filter(Boolean).join('+'));
          assert(!/(.)\1\1/.test(q.pattern),'Repeated tram control at '+run.index);
        }
        orders.add(q.pattern);
      }
      if(run.verification.reserve==='mix'){
        const q=run.verification.quality;
        recipes.push(q.kiln?'kiln':'garden');
        patterns.add(q.pattern);
      }
    }
    assert.equal(run.index,136);
    console.log(JSON.stringify({crossings:crossings.length,convoys:crossings.filter(c=>c==='convoy').length,manifests:manifests.size}));
    if(prefer==='sprint'){
      assert(manifests.size>=2,'No variation in water berths or payouts');
      assert(plates.length>=2&&new Set(plates.map(p=>p[1])).size>=2,'No variety in storage circuits');
      console.log(JSON.stringify({stores:stores.length,plates}));
      assert(flights.length>0,'The synthetic late route no longer covers the flight offer');
      console.log(JSON.stringify({flights}));
      assert(races.includes('tram')&&races.includes('bells'));
      assert(races.every((name,i)=>!i||races[i-1]!==name),'Repeated sprint on the same journey');
      assert(scores.size>=2);
      assert(boosts.size>=2,'All trams used the same pressure settings');
      console.log(JSON.stringify({highPressure:[...boosts]}));
      const concerts=races.filter(name=>name==='bells').length;
      console.log(JSON.stringify({races:races.length,trams:races.length-concerts,concerts,scores:scores.size,patterns:orders.size}));
    }
    if(prefer==='mix'){
      assert(recipes.includes('garden')&&recipes.includes('kiln'));
      assert(recipes.every((name,i)=>!i||recipes[i-1]!==name),'Repeated recipe on the same journey');
      const kilns=recipes.filter(name=>name==='kiln').length;
      console.log(JSON.stringify({recipes:recipes.length,gardens:recipes.length-kilns,kilns,patterns:patterns.size}));
    }
    assert(totals[prefer]>before);
    console.log(JSON.stringify({prefer,pairs,played:45,favorite:totals[prefer]-before,last:run.index,maxRejected:totals.maxRejected}));
  }
}
