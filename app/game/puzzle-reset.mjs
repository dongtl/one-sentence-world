// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {validateCarriedFact} from './schema.mjs';
const pair=(zh,en)=>({zh,en});
const names={water:['水','water'],power:['电','power']};
export function synthesizeResetPuzzle({index,seed,remembered,target,attempt=0,varyAmounts=false}){
  const fact=validateCarriedFact(remembered),resource=fact.definition.type==='resource';
  const pocket=resource?fact.definition.field:((seed+index+attempt)%2?'water':'power'),fund=pocket==='water'?'power':'water';
  // Flipping the material and the amount in lockstep would exhaust a
  // repeated pair of jobs after eight dry puzzles. Try both amounts for each.
  const amountTrial=target.journey||varyAmounts?attempt^(attempt>>>1):attempt;
  let value=resource?1+((fact.value+attempt+1)%3):2+((seed+amountTrial)%2);
  if(resource&&value===fact.value)value=value%3+1;
  const [pocketZh,pocketEn]=names[pocket],[fundZh,fundEn]=names[fund];
  const routing=target.tags.includes('routing'),timed=target.tags.includes('timed'),exchange=target.tags.includes('exchange');
  const staged=target.minInteractions>=4||target.tags.includes('ordering');
  const fields={primed:{start:0,max:1,label:pair('蓄能完成','Reservoir prepared')},built:{start:0,max:1,label:pair('回声已调谐','Echo tuned')},complete:{start:0,max:1,label:pair('封印已开启','Seal open')}};
  if(staged)fields.staged={start:0,max:1,label:pair('共振已稳定','Resonance stabilized')};
  if(routing)fields.route={start:0,max:1,label:pair('回声档位','Echo route')};
  if(timed)fields.window={start:0,max:12,label:pair('共振窗口','Resonance window')};
  const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)}),mode=v=>routing?[['route','=',v]]:[],clock=timed?[['window','>=',1]]:[];
  const theme=[['回声','Echo'],['余晖','Afterglow'],['压差','Pressure'],['冷凝','Condensate']][(seed+index+attempt)%4];
  const seal=theme[0]+'封印 '+index,sealEn=theme[1]+' seal '+index;
  const devices=[
    {key:'reservoir',kind:pocket==='water'?'pump':'relay',label:pair(theme[0]+'蓄能器',theme[1]+' reservoir'),
      hint:pair('凭继承事实，将'+pocketZh+'变为 '+value+' 格并耗尽'+fundZh+'。保留新'+pocketZh+'量重置，可恢复另一资源。',
        'Use the carried fact to set '+pocketEn+' to '+value+' and empty '+fundEn+'. Retain the new '+pocketEn+' level to restore the other resource.'),stateField:'primed',
      actions:[act([['memory','=',fact.value],['primed','=',0],[fund,'=',3],...mode(0)],{primed:1,[pocket]:value,[fund]:0},{},'新资源已蓄好，选择保留的事实。','The resource is stored. Choose which true fact to retain.')]},
    {key:'tuner',kind:'console',label:pair('回声调谐台','Echo tuner'),
      hint:pair('需要 '+value+' 格'+pocketZh+'和满'+fundZh+'；消耗一格'+fundZh+'完成调谐。','Needs '+value+' '+pocketEn+' and full '+fundEn+'. Spend one '+fundEn+' to tune.'),stateField:'built',
      actions:[act([['built','=',0],[pocket,'=',value],[fund,'=',3],...mode(1)],{built:1,...(timed?{window:12}:{})},{[fund]:-1},'回声完成调谐。','The echo is tuned.')]}
  ];
  if(staged)devices.push({key:'stabilizer',kind:'frost',label:pair('共振稳定器','Resonance stabilizer'),
    hint:pair('调谐后消耗一格'+fundZh+'稳定共振。','After tuning, spend one '+fundEn+' to stabilize resonance.'),stateField:'staged',
    actions:[act([['built','=',1],['staged','=',0],[fund,'>=',1],...clock],{staged:1},{[fund]:-1},'共振已稳定。','Resonance is stable.')]});
  devices.push({key:'seal',kind:'lock',label:pair(seal,sealEn),
    hint:pair('完成'+(staged?'稳定':'调谐')+'后，'+(exchange?'用一格'+pocketZh+'回收一格'+fundZh:'用剩余'+fundZh)+'打开封印。',
      'After '+(staged?'stabilizing':'tuning')+', '+(exchange?'exchange one '+pocketEn+' for one '+fundEn:'spend the remaining '+fundEn)+' to open the seal.'),stateField:'complete',
    actions:[act([[staged?'staged':'built','=',1],['complete','=',0],[fund,'>=',exchange?0:staged?1:2],...(exchange?[[pocket,'>=',1]]:[]),...mode(0),...clock],{complete:1},
      exchange?{[pocket]:-1,[fund]:1}:{[fund]:-(staged?1:2)},'封印已开启。','The seal is open.')]});
  if(routing)devices.push({key:'selector',kind:'switch',label:pair('回声换向器','Echo selector'),hint:pair('在 A、B 档之间切换。','Switch between A and B routes.'),stateField:'route',actions:[
    act([['route','=',0]],{route:1},{},'切到 B 档。','Route B selected.'),act([['route','=',1]],{route:0},{},'切回 A 档。','Route A selected.')]});
  return {programVersion:1,title:pair(theme[0]+'重构室',theme[1]+' reconstruction room'),
    intro:pair('让彼此排斥的资源在重置后相遇，再打开'+theme[0]+'封印。','Bring incompatible resources together across a reset, then open the '+theme[1].toLowerCase()+' seal.'),
    challenge:pair('继承事实只能用于蓄能阶段。蓄能后'+fundZh+'会耗尽，必须选择一条当前真实事实重置；其余装置和记忆会恢复默认。',
      'The incoming fact enables preparation. Preparation empties '+fundEn+'. A truthful one-fact reset is necessary; all other devices and memories return to their defaults.'),
    resources:{[pocket]:0,[fund]:3},fields,devices,layout:['open','ring','split'][(seed+attempt)%3],exit:[['complete','=',1]],...(timed?{timers:['window']}:{}),
    outgoing:{device:'seal',field:'complete',property:'resonating',label:pair(seal+'状态',sealEn+' state'),
      statements:{zh:[seal+'尚未共振',seal+'已经共振'],en:[sealEn+' is not resonating.',sealEn+' is resonating.']}}};
}
