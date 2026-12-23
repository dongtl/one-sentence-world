// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const bit=(zh,en,start=0)=>({start,max:1,label:pair(zh,en)});
const eq=(field,n)=>[field,'=',n];
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
const names=['a','b','c'];
const bits=mask=>names.map((_,i)=>(mask>>(2-i))&1);
const pattern=mask=>bits(mask).map((value,i)=>eq(names[i],value));
const glyphs=mask=>bits(mask).map(v=>v?'●':'○').join('');

export const loomTitle=pair('星纹织机','Starlight loom');

// A paired shuttle is an involution. Compile all four input combinations
// into ordinary guards so the game, verifier and model use the same rules.
function shuttle(key,ids,display){
  const tag=ids.join('').toUpperCase(),single=ids.length===1;
  const label=single?pair(tag+' 单针',tag+' needle'):pair(tag+' 双梭',tag+' shuttle');
  const hint=single?pair('只翻转 B 灯，另外两盏保持不变。','Flip only B. The other two lights stay unchanged.'):
    pair('同时翻转 '+tag+' 两盏灯，亮变暗，暗变亮。再按一次可以还原。',
      'Toggle both '+tag+' lights at once. Press again to undo the change.');
  const actions=Array.from({length:1<<ids.length},(_,mask)=>{
    const values=ids.map((_,i)=>(mask>>i)&1);
    return action([eq('sent',0),...ids.map((id,i)=>eq(id,values[i]))],
      Object.fromEntries(ids.map((id,i)=>[id,1-values[i]])),{},
      tag+' 已翻转。',tag+' toggled.');
  });
  return {key,kind:single?'crank':'switch',label,hint,stateField:display,actions};
}

export function loomPuzzle({remembered,index,seed,target},beats=9){
  const charge=target?.journey?1:remembered.value,timed=target?.requiresTimeWindow===true;
  // All starting patterns are different. Both pairs affect B, so only
  // the single needle can change the parity needed for the first imprint.
  const initial=(charge+1)%4,base=initial^[4,1,7][(seed+index+charge)%3];
  const quick=[2,6,3][(seed+index+1)%3],water=base^quick,power=water^7;
  const price=charge>=2?2:1;
  const [a,b,c]=bits(initial);
  const fields={a:bit('A','A',a),b:bit('B','B',b),c:bit('C','C',c),
    woven:bit('底纹已记录','Base recorded'),sent:bit('星门已点亮','Star gate lit')};
  if(timed)fields.pulse={start:0,max:beats,label:pair('星门余拍','Gate beats')};
  const imprint=action([eq('memory',remembered.value),eq('woven',0),...pattern(base)],{woven:1,...(timed?{pulse:beats}:{})},
    {water:-1,power:1},'已记下底纹。继续翻灯，选择水纹或电纹。','Base recorded. Toggle the lights for a water or charge finish.');
  const retry=action([eq('woven',1),eq('sent',0),eq('pulse',0)],{pulse:beats},{},
    '已重新计时，灯光和水电保持不变。','Clock restarted. Lights and reserves are unchanged.');
  const clockZh=timed?'记录后限 '+beats+' 拍。超时可回织机免费续时，保留灯光。':'';
  const clockEn=timed?' You have '+beats+' beats after recording. Return to the loom after expiry to restart the clock for free. Your lights stay set.':'';
  const finish=[eq('woven',1),eq('sent',0),...(timed?[['pulse','>=',1]]:[])];
  const gate='星门 '+index,name='Star gate '+index;
  return {programVersion:1,layout:'open',title:{...loomTitle},resources:{water:3,power:charge},fields,
    ...(timed?{timers:['pulse']}:{}),
    intro:pair('翻灯拼出 '+glyphs(base)+'，在织机记录底纹。再拼出一种新图案，点亮星门。',
      'Match '+glyphs(base)+' and record it at the loom. Then make a second pattern and light the star gate.'),
    challenge:pair('● 亮，○ 暗。双梭同时翻两盏灯，单针只翻 B。底纹记录后，水纹 '+glyphs(water)+' 能带满水，电纹 '+glyphs(power)+' 能留更多电。'+clockZh,
      '● on, ○ off. A shuttle flips two lights. The needle flips B alone. After recording, choose '+glyphs(water)+' for full water or '+glyphs(power)+' for more charge.'+clockEn),
    devices:[
      {key:'loom',kind:'console',label:pair('星纹织机','Starlight loom'),stateField:'woven',
        hint:pair((target?.journey?'保留带来的装置状态。':'需要继承的 '+charge+' 格电。')+'拼出 '+glyphs(base)+' 后用 1 水换 1 电，电量最多 3 格。'+clockZh,
          (target?.journey?'Keep the device state. ':'Keep the inherited charge of '+charge+'. ')+'Match '+glyphs(base)+' to trade 1 water for 1 charge, capped at 3.'+clockEn),
        actions:timed?[imprint,retry]:[imprint]},
      shuttle('left',['a','b'],'a'),shuttle('needle',['b'],'b'),shuttle('right',['b','c'],'c'),
      {key:'gate',kind:'lock',label:pair(gate,name),stateField:'sent',
        hint:pair('水纹 '+glyphs(water)+' 用 '+price+' 电换 1 水。电纹 '+glyphs(power)+' 用 1 水换 1 电。容量上限 3 格。'+clockZh,
          'Water '+glyphs(water)+' trades '+price+' charge for 1 water. Charge '+glyphs(power)+' trades 1 water for 1 charge. Both cap at 3.'+clockEn),
        actions:[
          action([...finish,...pattern(water)],{sent:1},{water:1,power:-price},'水纹完成，水箱已满。','Water weave complete. The tank is full.'),
          action([...finish,...pattern(power)],{sent:1},{water:-1,power:1},'电纹完成，保留了更多电。','Charge weave complete. You kept more power.')
        ]}
    ],
    exit:[eq('sent',1)],outgoing:{device:'gate',field:'sent',property:'lit',label:pair(gate+'状态',name+' state'),
      statements:{zh:[gate+'尚未点亮',gate+'已经点亮'],en:[name+' is dark.',name+' is lit.']}}};
}
