// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {generateRoom} from '../app/game/harness.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {createGameServer} from '../server.mjs';
import {replay} from '../app/game/engine.mjs';
import {choiceProgram,puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
const request=()=>({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:puzzleFact(),history:[],recent:[],library:{}});

test('新模型路径提交自由规则程序，经真实规则质量和绘图验收后标为模型',async()=>{
  const records=[],events=[];let designed=0,drawn=0;
  const level=await generateRoom(request(),{provider:{modelName:'test-model',async planPuzzle(context){
    designed++;assert.equal(context.example,undefined);assert(context.target.tags.length);return choiceProgram();
  },async draw(){drawn++;return deviceRecipe;}},onDiagnostic:record=>records.push(record),onProgress:event=>events.push(event)});
  assert.equal(level.source,'model');assert.equal(designed,1);assert.equal(drawn,1);
  assert.equal(level.qualityVersion,1);assert(level.quality.decisions>0);assert(level.quality.minInteractions>=3);
  assert(level.brief.challenge.en);assert(level.design.programVersion===1);
  assert(events.some(event=>event.stage==='quality'&&event.status==='accepted'));
  assert(records.length===1&&records[0].programs.length===1);
  assert(replay(level.room,level.solution,request().remembered).state.won);
});

test('结构可解但无玩法的程序会退回设计工位，修复后才交付',async()=>{
  const bad=choiceProgram();bad.devices=bad.devices.filter(device=>['collector','output'].includes(device.key));
  bad.devices.find(device=>device.key==='output').actions=[{when:[['primed','=',1]],set:{ready:1},add:{},text:{zh:'出口打开',en:'The exit opened.'}}];
  const feedback=[];
  const level=await generateRoom(request(),{provider:{async planPuzzle(context){feedback.push(context.feedback);return feedback.length===1?bad:choiceProgram();},async draw(){return deviceRecipe;}}});
  assert.equal(level.source,'model');assert.equal(feedback.length,2);assert.match(feedback[1],/交互|选择/);
  assert.match(feedback[1],/Engine measured/);
  assert(level.collaboration.some(event=>event.stage==='quality'&&event.status==='rejected'));
});

test('无解程序收到真实可达状态与未生效装置反馈，而非只收到无解标签',async()=>{
  const bad=choiceProgram(),feedback=[];
  const work=bad.devices.find(device=>device.key==='workshop');work.actions[0].when=[['water','>=',3],['power','>=',3]];
  const level=await generateRoom(request(),{provider:{async planPuzzle(context){feedback.push(context.feedback);return feedback.length===1?bad:choiceProgram();},async draw(){return deviceRecipe;}}});
  assert.equal(level.source,'model');assert.match(feedback[1],/Engine reachable/);assert.match(feedback[1],/Workshop/);
});

test('新生成的离线与模型失败回退均经过质量检查，不能伪称模型',async()=>{
  const a=await generateRoom(request());assert.equal(a.source,'offline');assert(a.quality.decisions>=1);
  const b=await generateRoom(request(),{provider:{async planPuzzle(){throw new Error('fixture unavailable');},async draw(){return deviceRecipe;}}});
  assert.equal(b.source,'offline');assert.equal(b.provenance.model,null);assert.equal(b.qualityVersion,1);
  assert(b.attempts.some(attempt=>attempt.source==='model'&&!attempt.accepted));
  assert(b.collaboration.some(event=>event.stage==='fallback'));
});

test('新模型提示提供程序协议与挑战历史，不提供旧检测器模板',async()=>{
  const provider=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/v1/chat/completions',OSW_MODEL_NAME:'fixture'},async(_,init)=>{
    const body=JSON.parse(init.body),details=JSON.parse(body.messages[1].content);
    assert.equal(details.task,'plan-puzzle');assert.equal(details.example,undefined);
    assert.equal(details.carried.alias,'memory');assert.equal(details.carried.value,request().remembered.value);
    assert.equal(details.remembered,undefined);
    assert.doesNotMatch(body.messages[0].content,/Preserve that chain|Prefer ONE small/);
    assert.match(body.messages[0].content,/Declare outgoing.field in fields/);
    assert.match(body.messages[0].content,/No failure\/no-op actions/);
    assert.match(body.messages[0].content,/memory.*when.*winning/s);
    assert(details.target&&details.programGuide);
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(choiceProgram())}}]}));
  });
  assert.equal(typeof provider.planPuzzle,'function');
  const program=await provider.planPuzzle({...request(),target:{tags:['resource','exchange'],minInteractions:3,minDecisions:1}},AbortSignal.timeout(2000));
  assert.equal(program.programVersion,1);
});

test('DeepSeek 可选择低强度初稿思考且绘图仍快速，只消费最终公开规则',async()=>{
  const provider=modelFromEnvironment({OSW_MODEL_URL:'https://api.deepseek.com/chat/completions',OSW_MODEL_NAME:'deepseek-flash',OSW_PUZZLE_THINKING:'enabled'},async(_,init)=>{
    const payload=JSON.parse(init.body),task=JSON.parse(payload.messages[1].content).task;
    assert.equal(payload.thinking.type,task==='plan-puzzle'?'enabled':'disabled');
    assert.equal(payload.reasoning_effort,task==='plan-puzzle'?'low':undefined);
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(task==='plan-puzzle'?choiceProgram():deviceRecipe),reasoning_content:'PRIVATE_REASONING'}}]}));
  });
  const program=await provider.planPuzzle({...request(),target:{tags:['resource','exchange'],minInteractions:3,minDecisions:1}},AbortSignal.timeout(2000));
  assert.equal(program.programVersion,1);assert.doesNotMatch(JSON.stringify(program),/PRIVATE_REASONING/);
  await provider.draw({id:'fixture'});
});

test('开放程序允许预算内四次定点修复，第三次真实合格才接受',async()=>{
  let calls=0;
  const level=await generateRoom(request(),{provider:{async planPuzzle(){calls++;if(calls<3)throw new Error('invalid program');return choiceProgram();},async draw(){return deviceRecipe;}}});
  assert.equal(calls,3);assert.equal(level.source,'model');assert(level.quality.decisions>0);
});

test('服务校验新协议历史并记录真实交付，日志故障不破坏返回结果',async t=>{
  const records=[];const server=createGameServer({generationLogger:record=>{records.push(record);throw new Error('disk full');}}).listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());const base='http://127.0.0.1:'+server.address().port;
  const send=body=>fetch(base+'/api/next',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const response=await send(request());assert.equal(response.status,200);const level=await response.json();
  assert.equal(level.qualityVersion,1);assert(level.quality.exhaustive);assert.equal(records.length,1);
  assert(level.diagnosticId);assert.equal(records[0].id,level.diagnosticId);
  for(const invalid of [{...request(),qualityVersion:99},{...request(),history:[{mechanics:'fake'}]},
    {...request(),history:Array.from({length:21},()=>({}))}])assert.equal((await send(invalid)).status,400);
  const health=await fetch(base+'/api/health').then(r=>r.json());assert.equal(health.qualityVersion,1);
});
