// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {mkdir,appendFile,rename,unlink,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const FIELDS=['id','index','seed','qualityVersion','source','model','target','history','remembered','brief','quality',
  'programs','design','room','attempts','searchFailures','stages','error'];
export function createGenerationLogger({directory,maxFileBytes=4_000_000,maxFiles=4,maxRecordBytes=128_000,secrets=[]}={}) {
  const root=resolve(directory),active=join(root,'runs.ndjson');let queue=Promise.resolve();
  const privateValues=secrets.filter(value=>typeof value==='string'&&value.length>=4);
  const clean=(value,depth=0)=>{
    if(depth>16)return '[depth limit]';
    if(typeof value==='string'){let text=value.slice(0,2048);for(const secret of privateValues)text=text.split(secret).join('[redacted]');return text;}
    if(Array.isArray(value))return value.slice(0,128).map(item=>clean(item,depth+1));
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).slice(0,64)
      .filter(([key])=>!['__proto__','constructor','prototype','headers','env','authorization','api_key','apikey','password','credentials','cookie','secret'].includes(key.toLowerCase()))
      .map(([key,item])=>[key,clean(item,depth+1)]));
    return ['number','boolean'].includes(typeof value)||value===null?value:null;
  };
  return record=>{
    const task=queue.then(async()=>{
      try{
        let safe={timestamp:new Date().toISOString(),...Object.fromEntries(FIELDS.filter(key=>Object.hasOwn(record,key)).map(key=>[key,clean(record[key])]))};
        let line=JSON.stringify(safe)+'\n';
        if(Buffer.byteLength(line)>maxRecordBytes){safe={timestamp:safe.timestamp,id:safe.id,index:safe.index,seed:safe.seed,source:safe.source,
          model:safe.model,error:safe.error,truncated:true};line=JSON.stringify(safe)+'\n';}
        await mkdir(root,{recursive:true});
        const size=await stat(active).then(info=>info.size).catch(()=>0);
        if(size&&size+Buffer.byteLength(line)>maxFileBytes){
          const last=join(root,'runs.'+(maxFiles-1)+'.ndjson');await unlink(last).catch(error=>{if(error.code!=='ENOENT')throw error;});
          for(let index=maxFiles-2;index>=1;index--)await rename(join(root,'runs.'+index+'.ndjson'),join(root,'runs.'+(index+1)+'.ndjson')).catch(error=>{if(error.code!=='ENOENT')throw error;});
          if(maxFiles>1)await rename(active,join(root,'runs.1.ndjson'));else await unlink(active);
        }
        await appendFile(active,line,{encoding:'utf8',mode:0o600});return true;
      }catch{return false;}
    });
    queue=task.then(()=>{},()=>{});return task;
  };
}
