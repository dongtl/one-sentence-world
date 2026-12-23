// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const field=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const eq=(id,n)=>[id,'=',n];
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

// Either valve can be closed before committing. Filling the press chooses
// the reserve; packing requires a second visit with both valves closed.
export function pressPuzzle({index,remembered}){
  const label='货运闸 '+index,name='Freight gate '+index;
  const fields={
    waterOpen:field('蓄水阀已打开','Water valve open'),powerOpen:field('蓄电阀已打开','Power valve open'),
    filled:field('压机已装料','Press loaded'),hot:field('压机过热','Press overheated'),
    packed:field('货物已封装','Parcel packed'),sent:field('货物已发出','Parcel shipped')
  };
  const shut=[eq('waterOpen',0),eq('powerOpen',0)];
  const load=[eq('memory',remembered.value),eq('filled',0)];
  function valve(key,id,zh,en){
    return {key,kind:'valve',label:pair(zh,en),stateField:id,
      hint:pair('两阀只能开一个。装料前可以关阀改选，装料后要关回原阀。',
        'Only one valve can open. Close it to change your mind before loading. After loading, close the same valve.'),
      actions:[
        action([...shut,eq('filled',0)],{[id]:1},{},zh+'已打开。请查看压机的装料条件。',en+' opened. Check the loading requirements at the press.'),
        action([eq(id,1)],{[id]:0},{},zh+'已关闭。',en+' closed.')
      ]};
  }
  const press={key:'press',kind:'console',label:pair('双程压机','Two-stroke press'),
    hint:pair('装料需要继承事实，丢失时可重开本关恢复。蓄水用 2 电换 1 水。蓄电用 1 水换 1 电，随后要散热。两阀关闭且压机冷却后，再压一次封装。',
      'Loading needs the carried fact. Restart the room to recover it if lost. Water mode trades 2 power for 1 water. Power mode trades 1 water for 1 power and needs venting. Press again to pack once cool with both valves shut.'),
    actions:[
      action([...load,eq('waterOpen',1),['power','>=',2]],{filled:1},{power:-2,water:1},
        '已用电蓄水。关掉蓄水阀，再回压机封装。','Water stored. Close the water valve and return to the press to pack.'),
      action([...load,eq('powerOpen',1),['water','>=',1]],{filled:1,hot:1},{water:-1,power:1},
        '已用水蓄电。关掉蓄电阀，散热后再回来封装。','Power stored. Close the power valve and vent the press before packing.'),
      action([...shut,eq('filled',1),eq('hot',0),eq('packed',0)],{packed:1},{},
        '封装完成，可以发货。','The parcel is packed and ready to ship.')
    ]};
  const vent={key:'vent',kind:'frost',label:pair('散热鳍片','Cooling fins'),
    hint:pair('只有蓄电会让压机过热。消耗 1 电散热，蓄水时可以跳过。',
      'Only power mode overheats the press. Spend 1 power to cool it. Skip this in water mode.'),
    actions:[action([eq('hot',1),['power','>=',1]],{hot:0},{power:-1},'压机已冷却。','The press has cooled.')]};
  const dispatch={key:'dispatch',kind:'lock',label:pair(label,name),stateField:'sent',
    hint:pair('封装后才能发货。剩余水电可作为下一关的记忆。','Ship the packed parcel. Either remaining resource can become the next memory.'),
    actions:[action([eq('packed',1),eq('sent',0)],{sent:1},{},'货物已发出，出口开启。','The parcel shipped. The exit is open.')]};
  return {programVersion:1,layout:'open',resources:{water:2,power:2},fields,
    title:pair('双程货运站','Two-stroke depot'),
    intro:pair('给压机选一路供给，封装并发出货物。','Choose a supply line, pack the parcel and ship it.'),
    challenge:pair('下一关想带满水，还是留着电？蓄水线省一次操作，但会耗尽电池。蓄电线要额外散热。装料前可以改选，装料后就定了。',
      'Carry a full tank or keep some power? Water mode saves one operation but drains the battery. Power mode requires cooling. You can switch until you load the press.'),
    devices:[press,valve('waterValve','waterOpen','蓄水阀','Water valve'),vent,
      valve('powerValve','powerOpen','蓄电阀','Power valve'),dispatch],
    exit:[eq('sent',1)],outgoing:{device:'dispatch',field:'sent',property:'shipped',
      label:pair(label+'状态',name+' status'),statements:{zh:[label+'尚未发货',label+'已经发货'],
        en:[name+' has not shipped the parcel.',name+' has shipped the parcel.']}}};
}
