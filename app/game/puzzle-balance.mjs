// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const eq=(id,value)=>[id,'=',value];
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

export const scaleTitle=pair('潮汐天平','Tide scales');

export function balancePuzzle({index,remembered}){
  const label='潮汐闸 '+index,name='Tide gate '+index;
  const running=[eq('released',1),eq('open',0)];
  const gate=[...running,eq('marked',1)];
  return {programVersion:1,title:{...scaleTitle},layout:'open',resources:{water:2,power:2},
    intro:pair('启动绞盘，将指针调到 1，再操作绞盘刻下水位。','Start the winch, reach 1, then operate the winch again to mark the tide.'),
    challenge:pair('指针从 0 起步。正转加 2，反转减 3，不能越过 0 或 5。刻下水位后，在 1 花 2 电开闸，或调到 5 保住满电。',
      'Start at 0. Forward adds 2. Reverse subtracts 3. Stay between 0 and 5. After marking, open at 1 for 2 power or reach 5 to keep a full battery.'),
    fields:{released:field(1,'绞盘已启动','Winch running'),reverse:field(1,'反转档','Reverse gear'),
      scale:field(5,'潮位','Tide'),marked:field(1,'水位已刻录','Tide marked'),open:field(1,'潮汐闸已开启','Tide gate open')},
    devices:[
      {key:'winch',kind:'crank',label:pair('潮汐绞盘','Tide winch'),
        hint:pair('凭继承事实用 1 水换 1 电启动。之后每次按当前档位移动指针。第一次到 1 时，再按一次刻录。越界时请换向。',
          'Use the carried fact to start. Trade 1 water for 1 power. Each turn moves the needle in the selected gear. At 1, press again to mark. Change direction at a limit.'),
        actions:[
          action([eq('memory',remembered.value),eq('released',0),['water','>=',1]],{released:1},{water:-1,power:1},
            '绞盘启动，当前正转。','Winch started in forward gear.'),
          action([...running,eq('scale',1),eq('marked',0)],{marked:1},{},
            '水位已刻录。在 1 花 2 电开闸，或调到 5 免电开闸。','Tide marked. Open at 1 for 2 power, or at 5 for free.'),
          action([...running,eq('reverse',0),['scale','<=',3]],{},{scale:2},'指针前进 2 格。','Needle advanced 2 marks.'),
          action([...running,eq('reverse',1),['scale','>=',3]],{},{scale:-3},'指针后退 3 格。','Needle moved back 3 marks.')
        ]},
      {key:'reverse',kind:'switch',label:pair('绞盘换向杆','Gear lever'),stateField:'reverse',
        hint:pair('只换档，不移动指针。正转加 2，反转减 3。','Changes gear without moving the needle. Forward adds 2. Reverse subtracts 3.'),
        actions:[
          action([...running,eq('reverse',0)],{reverse:1},{},'已换到反转档，绞盘每次减 3。','Reverse gear. The winch subtracts 3.'),
          action([...running,eq('reverse',1)],{reverse:0},{},'已换到正转档，绞盘每次加 2。','Forward gear. The winch adds 2.')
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
