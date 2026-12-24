// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const eq=(id,value)=>[id,'=',value];
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

export const scaleTitle=pair('潮汐天平','Tide scales');

export function balancePuzzle({index,remembered,target,seed,attempt=0}){
  const inherited=target?.deviceRoute==='tune';
  const battery=target?.noTimers&&remembered.definition.field==='power';
  const label=inherited?'潮汐闸':'潮汐闸 '+index,name=inherited?'Tide gate':'Tide gate '+index;
  // Both ratios can mark 1 and then reach 5. The 3 / 2 ratio makes
  // marking faster but requires three more gear changes to save power.
  const highGear=battery?attempt%2===0:inherited&&seed%4<2;
  const up=highGear?3:2,down=5-up;
  const steps=pair('正转加 '+up+'，反转减 '+down+'。','Forward adds '+up+'. Reverse subtracts '+down+'.');
  const running=[eq('released',1),eq('open',0)];
  const gate=[...running,eq('marked',1)];
  return {programVersion:1,title:{...scaleTitle},layout:'open',resources:{water:2,power:2},
    intro:inherited?pair('3 号装置接上了潮汐绞盘。在 3 号转动指针，用 4 号换向。到 1 时再按 3 号刻录。','Your old device #3 now drives a tide gauge. Turn it at #3, change gear at #4, then use #3 at 1 to mark the tide.'):
      pair('启动绞盘，将指针调到 1，再操作绞盘刻下水位。','Start the winch, reach 1, then operate the winch again to mark the tide.'),
    challenge:pair('指针从 0 起步。'+steps.zh+'不能越过 0 或 5。刻下水位后，在 1 花 2 电开闸，或调到 5 保住满电。',
      'Start at 0. '+steps.en+' Stay between 0 and 5. After marking, open at 1 for 2 power or reach 5 to keep a full battery.'),
    fields:{released:field(1,'绞盘已启动','Winch running'),reverse:field(1,'反转档','Reverse gear'),
      scale:field(5,'潮位','Tide'),marked:field(1,'水位已刻录','Tide marked'),open:field(1,'潮汐闸已开启','Tide gate open')},
    devices:[
      {key:'winch',kind:'crank',label:pair('潮汐绞盘','Tide winch'),
        hint:battery?pair('凭继承的 '+remembered.value+' 格电，花 1 水启动并充满电池。按当前档位移动指针，到 1 再按一次刻录。越界时换向。',
          'Start with the inherited '+remembered.value+' charge. Spend 1 water to fill the battery. Turn in the selected gear. At 1 press again to mark. Reverse at a limit.'):
          pair('凭继承事实用 1 水换 1 电启动。之后每次按当前档位移动指针。第一次到 1 时，再按一次刻录。越界时请换向。',
          'Use the carried fact to start. Trade 1 water for 1 power. Each turn moves the needle in the selected gear. At 1, press again to mark. Change direction at a limit.'),
        actions:[
          // Device runs start with two charge. A battery run can start
          // empty, so its first operation must fund both advertised exits.
          action([eq('memory',remembered.value),eq('released',0),['water','>=',1]],
            battery?{released:1,power:3}:{released:1},battery?{water:-1}:{water:-1,power:1},
            '绞盘启动，当前正转。','Winch started in forward gear.'),
          action([...running,eq('scale',1),eq('marked',0)],{marked:1},{},
            '水位已刻录。在 1 花 2 电开闸，或调到 5 免电开闸。','Tide marked. Open at 1 for 2 power, or at 5 for free.'),
          action([...running,eq('reverse',0),['scale','<=',5-up]],{},{scale:up},'指针前进 '+up+' 格。','Needle advanced '+up+' marks.'),
          action([...running,eq('reverse',1),['scale','>=',down]],{},{scale:-down},'指针后退 '+down+' 格。','Needle moved back '+down+' marks.')
        ]},
      {key:'reverse',kind:'switch',label:pair('绞盘换向杆','Gear lever'),stateField:'reverse',
        hint:pair('只换档，不移动指针。'+steps.zh,'Changes gear without moving the needle. '+steps.en),
        actions:[
          action([...running,eq('reverse',0)],{reverse:1},{},'已换到反转档，绞盘每次减 '+down+'。','Reverse gear. The winch subtracts '+down+'.'),
          action([...running,eq('reverse',1)],{reverse:0},{},'已换到正转档，绞盘每次加 '+up+'。','Forward gear. The winch adds '+up+'.')
        ]},
      {key:'gate',kind:'lock',label:pair(label,name),
        hint:pair('先在潮位 1 刻录，再决定付费或省电。闸门只接受刻度 1 或 5。','Mark the tide at 1 before choosing a price. The gate accepts only 1 or 5.'),
        actions:[
          action([...gate,eq('scale',1),['power','>=',2]],{open:1},{power:-2},'用 2 电开闸，剩余 1 电。','Spent 2 power to open the gate. One power remains.'),
          action([...gate,eq('scale',5)],{open:1},{},'潮汐推开闸门，电池仍是满的。','The tide opened the gate. Your battery is still full.')
        ]}
    ],
    exit:[eq('open',1)],outgoing:{device:'gate',field:'open',property:'open',
      label:pair(label+'状态',name+' state'),statements:{zh:[label+'尚未开启',label+'已经开启'],en:[name+' is shut.',name+' is open.']}}};
}
