// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const eq=(key,n)=>[key,'=',n];
const act=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const idle=[eq('clock',0),eq('done',0)];
const ready=[...idle,eq('wound',1)];

// Launch from the same tile [2,1] on every trip. The upper target fits
// even the long walk. Actual walking distances are checked in the graph.
const west=[[3,4],[3,3],[3,5],[2,4]],east=[[6,2],[5,3],[6,1],[5,2]];
const scoreSeed=({remembered,index,seed,attempt=0})=>(seed+index*13+remembered.value*7+attempt*17)>>>0;
const slots=n=>[[1,1],[...west[(n>>>3)%4]],[...east[(n>>>5)%4]],[7,5]];

export function bellSites(context){
  return {layout:'open',grid:['#########',...Array(5).fill('#.......#'),'#########'],deviceSlots:slots(scoreSeed(context))};
}

export function bellsPuzzle(context){
  const {remembered}=context;
  const power=remembered.value;
  const n=scoreSeed(context),[source,left,right,box]=slots(n);
  const clock=9+n%4,high=Math.floor(clock/2)+1,low=1+((n>>>2)%(high-2));
  const total=high+low;
  function bell(key,other,blue){
    const label=blue?pair('蓝钟','Blue bell'):pair('金钟','Gold bell');
    const hint=pair('第一声可选 '+high+' 或 '+low+' 拍。第二声和第一声共 '+total+' 拍。',
      'Start on '+high+' or '+low+' beats left. The two beats must total '+total+'.');
    function strike(beat,prior){
      return act([eq('wound',1),eq('done',0),eq(key,0),eq(other,prior),eq('clock',beat)],{clock:0,[key]:beat},
        label.zh+'记下 '+beat+' 拍。'+(prior?'去 6 号收曲。':'回 3 号，再起拍。'),
        label.en+' recorded '+beat+'. '+(prior?'Collect at #6.':'Start again at #3.'));
    }
    return {key,kind:blue?'pump':'crank',at:blue?left:right,label,hint,
      actions:[strike(high,0),strike(low,0),strike(high,low),strike(low,high)]};
  }
  const retry=key=>act([...ready,eq(key,0)],{clock},'重新起拍，已录的钟声保留。','Restarted. Your recording stays.');
  const erase=(key,other)=>act([...ready,[key,'>=',1],eq(other,0)],{[key]:0},
    '第一声已擦除。回 3 号重新选。','First note erased. Return to #3 to start over.');
  const collect=(blue,gold,water,power)=>act([...ready,eq('blue',blue),eq('gold',gold)],{done:1,water,power},
    '合奏已收录。得到 '+water+' 水 '+power+' 电。','Duet saved. '+water+' water and '+power+' charge.');
  return {programVersion:1,layout:'open',title:pair('双钟合奏','Twin bells'),
    intro:pair('在 3 号起拍，先敲任意一口钟。回 3 号再起拍，敲另一口钟。两次余拍相加得 '+total+'，到 6 号收曲。',
      'Start at #3. Ring either bell, return to #3 and start again for the other bell. The two readings must add up to '+total+'. Collect at #6.'),
    challenge:pair('蓝 '+high+' 金 '+low+' 补满水，蓝 '+low+' 金 '+high+' 充满电。走路和等待各耗 1 拍。超时回 3 号免费重来。只录了一声时，6 号可以擦除。',
      'Blue '+high+' and gold '+low+' fill the tank. Reverse those beats for full charge. Walking and waiting cost one beat per turn. Retry free at #3. Erase a lone recording at #6.'),
    fields:{wound:field(1,'发条已上紧','Wound up'),clock:field(clock,'本趟余拍','Beats left'),
      blue:field(high,'蓝钟录音','Blue recording'),gold:field(high,'金钟录音','Gold recording'),done:field(1,'合奏已收录','Duet saved')},
    resources:{water:3,power:0},timers:['clock'],devices:[
      {key:'start',kind:'relay',at:source,label:pair('起拍器','Conductor'),stateField:'wound',
        hint:pair('用继承的 '+power+' 电和 1 水上发条。每趟 '+clock+' 拍，超时免费重试。',
          'Wind with the inherited '+power+' charge and one water. Each trip gives '+clock+' beats. Retry for free.'),
        actions:[act([...idle,eq('wound',0),eq('memory',power),eq('water',3)],{wound:1,water:2,power:0,clock},
          '起拍。去敲蓝钟或金钟。','Start. Ring either bell.'),retry('blue'),retry('gold')]},
      bell('blue','gold',true),bell('gold','blue',false),
      {key:'box',kind:'lock',label:pair('八音盒','Music box'),at:box,stateField:'done',
        hint:pair('两声齐了就收曲。只有一声时可擦掉重录。','Save both notes, or erase a lone note to change your tune.'),
        actions:[collect(high,low,3,1),collect(low,high,1,3),erase('blue','gold'),erase('gold','blue')]}
    ],exit:[eq('wound',1),eq('done',1)],
    outgoing:{device:'box',field:'done',property:'duet',label:pair('八音盒录音','Music box recording'),
      statements:{zh:['八音盒里还没有合奏','八音盒已录下双钟合奏'],en:['The music box is empty.','The music box holds the duet.']}}};
}
