// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const flag=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
export const tideLockTitle=pair('双潮船闸','Twin tide lock');

// Both values differ from their defaults. Only a reset can produce a full
// battery at high water or leave the split charge beside a low water line.
export function tideLockPuzzle({remembered,seed,index}){
  const amount=remembered.value;
  const high=amount>=2?5-amount:2+((seed+index)%2);
  const charge=4-high;
  const label='双潮船闸 '+index,english='Twin tide lock '+index;
  const fields={
    split:flag('分潮完成','Tide split'),inlet:flag('进水口已打开','Intake open'),
    wheel:flag('水轮已旋转','Wheel spinning'),open:flag('船闸已开启','Lock open')
  };
  const idle=[['split','=',0],['inlet','=',0],['wheel','=',0]];
  const devices=[
    {key:'splitter',kind:'pump',label:pair('分潮机','Tide splitter'),stateField:'inlet',
      hint:pair('用继承的水量分潮。重置后，满电或水轮旋转时可在高水位打开进水口。',
        'Split the tide using the carried water. After a reset, open the intake at high water with full charge or a spinning wheel.'),
      actions:[
        act([['memory','=',amount],['power','=',3],...idle],{split:1,water:high,power:charge},{},
          '分潮完成。现在留水或留电重置，两条路都能开闸。','Tide split. Reset with water or charge. Either choice can open the lock.'),
        act([['water','=',high],['power','=',3],...idle],{inlet:1},{power:-1},
          '满电驱动进水口，水流已就绪。','Full charge powered the intake. Water can flow.'),
        act([['water','=',high],['wheel','=',1],['inlet','=',0],['power','=',0]],{inlet:1},{},
          '水轮带动进水口，回流可以发电了。','The wheel opened the intake. Return flow can now generate power.')
      ]},
    {key:'wheel',kind:'valve',label:pair('双向水轮','Reversible wheel'),stateField:'wheel',
      hint:pair('低水位时用剩余电量抽水。进水口打开后，有电可正转，无电可放水发电。',
        'At low water use the remaining charge to pump. With the intake open, run forward on power or drain the water to recharge an empty battery.'),
      actions:[
        act([['water','<=',1],['power','=',charge],...idle],{wheel:1,water:high,power:0},{},
          '抽水完成。水轮仍在旋转，可以驱动进水口。','Pumping complete. The spinning wheel can drive the intake.'),
        act([['inlet','=',1],['wheel','=',0],['power','=',2]],{wheel:1},{power:-1},
          '水轮正转，已为船闸留出一格电。','Forward flow leaves one charge to open the lock.'),
        act([['inlet','=',1],['wheel','=',1],['power','=',0],['water','=',high],['open','=',0]],{water:0,power:3},{},
          '回流发电完成，电池已满。','Return flow filled the battery.')
      ]},
    {key:'lock',kind:'lock',stateField:'open',label:pair(label,english),
      hint:pair('进水口打开、水轮旋转时，消耗 1 格电开闸。','With an open intake and a spinning wheel, spend 1 charge to open the lock.'),
      actions:[act([['inlet','=',1],['wheel','=',1],['power','>=',1],['open','=',0]],{open:1},{power:-1},
        '船闸已开启。到出口选择要带走的事实。','Lock open. Choose your next fact at the exit.')]}
  ];
  return {programVersion:1,title:tideLockTitle,layout:'open',fields,devices,
    resources:{water:amount===0?1:0,power:3},exit:[['open','=',1]],
    intro:pair('用分潮机改变水电，再留一句重置。','Use the tide splitter, then reset with one fact.'),
    challenge:pair('留水走正转，开闸后还能带走 '+high+' 格水。留电走回流，需要多操作一次，能带走 2 格电。两条路都要打开进水口并让水轮转起来。',
      'Keep water for forward flow and leave with '+high+' water. Keep charge for return flow and leave with 2 charge after one extra operation. Both routes need an open intake and a spinning wheel.'),
    outgoing:{device:'lock',field:'open',property:'open',label:pair(label+'状态',english+' state'),
      statements:{zh:[label+'尚未开启',label+'已经开启'],en:[english+' is closed.',english+' is open.']}}};
}
