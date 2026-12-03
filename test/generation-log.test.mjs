// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
const url=new URL('../app/server/generation-log.mjs',import.meta.url);
const logger=existsSync(url)?await import(url):{};
async function temporary(t){const directory=await mkdtemp(join(tmpdir(),'osw-diagnostics-'));t.after(async()=>{
  const target=resolve(directory);assert(target.startsWith(resolve(tmpdir())+sep)&&target.includes('osw-diagnostics-'));
  await rm(target,{recursive:true,force:true});
});return directory;}

test('日志只保存游戏设计字段，移除请求凭证并遮盖已知密钥',async t=>{
  assert.equal(typeof logger.createGenerationLogger,'function');const directory=await temporary(t);
  const record=logger.createGenerationLogger({directory,secrets:['sk-fixture-not-a-real-key']});
  const result=await record({id:'run-one',index:1,seed:12,source:'model',model:'fixture',
    brief:{title:{zh:'原创关卡',en:'Original room'}},programs:[{program:{programVersion:1,title:{zh:'原始提案',en:'Original proposal'}}}],
    stages:[{stage:'design',status:'accepted',detail:'sk-fixture-not-a-real-key'}],
    headers:{authorization:'Bearer leak'},env:{OSW_MODEL_API_KEY:'leak'},phrase:'untrusted player text'});
  assert.equal(result,true);const text=await readFile(join(directory,'runs.ndjson'),'utf8');
  assert(!text.includes('Bearer leak'));assert(!text.includes('untrusted player text'));assert(!text.includes('sk-fixture-not-a-real-key'));
  const data=JSON.parse(text);assert.equal(data.id,'run-one');assert.equal(data.programs[0].program.programVersion,1);
});

test('并发日志保持完整 JSON 并按大小轮转，损坏路径不会向游戏抛错',async t=>{
  assert.equal(typeof logger.createGenerationLogger,'function');const directory=await temporary(t);
  const record=logger.createGenerationLogger({directory,maxFileBytes:1300,maxFiles:2,maxRecordBytes:1000});
  await Promise.all(Array.from({length:12},(_,index)=>record({id:'run-'+index,index,seed:12,source:'offline',
    brief:{challenge:{zh:'测试'.repeat(50),en:'Test '.repeat(40)}}})));
  const files=await readdir(directory);assert(files.length<=2);
  for(const file of files)for(const line of (await readFile(join(directory,file),'utf8')).trim().split('\n'))assert(JSON.parse(line).id);
  const blocked=join(directory,'not-a-directory');await writeFile(blocked,'fixture');
  const failed=logger.createGenerationLogger({directory:blocked});assert.equal(await failed({id:'failed',index:1}),false);
});

test('显式启动时可读取可选环境文件，已有环境优先且模块导入不自动读配置',async t=>{
  const {loadOptionalEnvironment}=await import('../server.mjs');assert.equal(typeof loadOptionalEnvironment,'function');
  const directory=await temporary(t),path=join(directory,'fixture.env');
  const before=process.env.OSW_ENV_TEST,automatic=process.env.OSW_ENV_AUTO_TEST;
  t.after(()=>{if(before===undefined)delete process.env.OSW_ENV_TEST;else process.env.OSW_ENV_TEST=before;
    if(automatic===undefined)delete process.env.OSW_ENV_AUTO_TEST;else process.env.OSW_ENV_AUTO_TEST=automatic;});
  process.env.OSW_ENV_TEST='external';delete process.env.OSW_ENV_AUTO_TEST;
  await writeFile(path,'OSW_ENV_TEST=file\nOSW_ENV_AUTO_TEST=loaded\n');
  assert.equal(loadOptionalEnvironment(path),true);
  assert.equal(process.env.OSW_ENV_TEST,'external');assert.equal(process.env.OSW_ENV_AUTO_TEST,'loaded');
  assert.equal(loadOptionalEnvironment(join(directory,'absent.env')),false);
});
