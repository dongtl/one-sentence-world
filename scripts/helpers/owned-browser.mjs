// Copyright Dong. Own headless browser and disposable profile only.
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
export async function poll(check,message,timeout=15000){const start=Date.now();while(Date.now()-start<timeout){const result=await check();if(result)return result;await delay(80)}throw Error(message)}
export async function ownedBrowser(){
  const executable=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/chromium','/usr/bin/google-chrome'].find(path=>path&&existsSync(path));
  if(!executable)throw Error('Set BROWSER_PATH to an installed Chromium executable.');
  const profile=await mkdtemp(join(tmpdir(),'osw-ui-owned-'));
  let browser,socket;const errors=[];
  async function close(){
    // Edge can relaunch itself on Windows. The process handle then belongs to
    // the launcher, while the private debugging socket still reaches our browser.
    if(socket?.readyState===WebSocket.OPEN){
      const closed=once(socket,'close',{signal:AbortSignal.timeout(4000)}).catch(()=>{});
      socket.send(JSON.stringify({id:0,method:'Browser.close'}));
      await closed;
      // The page socket closes before Edge finishes releasing the profile.
      // Let our browser exit normally before resorting to termination.
      if(browser?.pid&&browser.exitCode===null&&browser.signalCode===null){
        await once(browser,'exit',{signal:AbortSignal.timeout(3000)}).catch(()=>{});
      }
    }
    socket?.close();
    if(browser?.pid&&browser.exitCode===null&&browser.signalCode===null){
      const exited=once(browser,'exit',{signal:AbortSignal.timeout(3000)}).catch(()=>{});
      browser.kill();
      await exited;
    }
    const path=resolve(profile);
    if(path.startsWith(resolve(tmpdir())+sep)&&path.includes('osw-ui-owned-')){
      await rm(path,{recursive:true,force:true,maxRetries:8,retryDelay:250});
    }
  }
  try{
    browser=spawn(executable,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
    const endpoint=await poll(async()=>{try{const[port]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/);return(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(t=>t.type==='page')?.webSocketDebuggerUrl}catch{return null}},'Browser startup failed');
    socket=new WebSocket(endpoint);await once(socket,'open');let sequence=0;const pending=new Map();
    socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);const item=pending.get(msg.id);if(!item)return;pending.delete(msg.id);clearTimeout(item.timer);msg.error?item.reject(Error(msg.error.message)):item.resolve(msg.result)});
    const command=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}))});
    const evaluate=async expression=>{const r=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
    await command('Runtime.enable');await command('Page.enable');
    return {command,evaluate,errors,close,click:selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`),select:(selector,value)=>evaluate(`document.querySelector(${JSON.stringify(selector)}).value=${JSON.stringify(value)};document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new Event('change'))`),async capture(path){const r=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path,Buffer.from(r.data,'base64'))}};
  }catch(error){await close();throw error}
}
