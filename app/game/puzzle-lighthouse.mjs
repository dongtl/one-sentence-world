// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {floorPlan} from './puzzle-layout.mjs';
const pair=(zh,en)=>({zh,en});
const eq=(field,value)=>[field,'=',value];
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

// The first visit changes the light AND the water level. Either truth
// survives the tide, never both. Full charge returns on the new shore.
export function lighthousePuzzle(context){
  const slots=floorPlan('ford',context).deviceSlots;
  const [boat,wheel,net]=slots.filter(([x])=>x<4);
  const far=slots.filter(([x])=>x>4);
  const [tower,port]=far.sort(([a],[b])=>b-a);
  const reserve=1+((context.seed>>>1)%2);
  const idle=eq('tide',0),full=eq('power',3),dark=eq('lit',0),lit=eq('lit',1);
  const tasks=[
    {key:'boat',kind:'relay',at:boat,label:pair('引航船','Pilot boat'),
      hint:pair('满水满电才能启航。花 1 电渡河，去对岸点亮灯塔。','Sail with a full tank and battery. Spend 1 charge to reach the lighthouse.'),
      actions:[act([eq('memory',3),full,idle,dark],{tide:1},{power:-1},'已开航。去对岸的 4 号灯塔。','Passage open. Visit lighthouse #4 across the water.')]},
    {key:'tower',kind:'lamp',at:tower,label:pair('回潮灯塔','Tide lighthouse'),
      hint:pair('第一次点灯会耗尽电力。重置后如果有水轮，就能靠水力再点一次灯。','The first light drains the battery. After a reset, the wheel can relight it without charge.'),
      actions:[act([eq('tide',1),dark],{tide:0,lit:1,water:reserve,power:0},{},
        '涨潮了。点「保留一句话」，在剩下的水量和灯光之间选一个。','High tide. Keep one fact now, either the remaining water or the light.'),
        act([eq('tide',2),dark],{lit:1},{},'水轮点亮了灯塔，电池仍是满的。','The wheel relit the beacon. Your battery is still full.')]},
    {key:'wheel',kind:'crank',at:wheel,label:pair('引水轮','Waterwheel'),
      hint:pair('保留 '+reserve+' 格水重置。用这些水推动水轮渡河，再去点灯。','Keep '+reserve+' water through the reset. Use it to turn the wheel, cross and relight the beacon.'),
      actions:[act([eq('water',reserve),full,idle,dark],{tide:2},{water:-reserve},
        '水轮已转动。过河给 4 号灯塔重新点灯。','Wheel turning. Cross and relight #4.')]},
    {key:'net',kind:'pump',at:net,label:pair('集雾网','Fog collector'),
      hint:pair('保留灯光重置。用满电从海雾中收集 3 水，并再次通航。','Keep the light through the reset. Spend a full battery to collect 3 water from the fog and reopen the crossing.'),
      actions:[act([eq('water',0),full,idle,lit],{tide:3},{water:3,power:-3},
        '水箱已满，灯塔还亮着。过河去 7 号码头。','Tank full. The beacon is still lit. Cross to pier #7.')]},
    {key:'port',kind:'lock',stateField:'safe',at:port,label:pair('归航码头','Home pier'),
      hint:pair('第二次渡河时，凭亮着的灯塔引船归港。','Guide the ship home on the second crossing with the beacon lit.'),
      actions:[act([['tide','>=',2],lit,eq('safe',0)],{safe:1},{},'船已归港。到出口留一句话。','Ship home. Choose a sentence at the exit.')]}
  ];
  return {programVersion:1,layout:'ford',title:pair('灯塔与潮汐','The returning tide'),
    intro:pair('涨潮会冲走航道。先渡河点灯，再留一句话把船带回来。','The tide will wash away the passage. Cross to light the beacon, then keep one fact to bring the ship home.'),
    challenge:pair('灯亮后留水量，水轮能帮你保住满电。留灯光，集雾网能帮你装满水箱。两种走法都要再次渡河。',
      'Keep the remaining water to drive the wheel and save a full battery. Keep the light to fill the tank with the fog collector. Cross again either way.'),
    resources:{water:0,power:3},fields:{tide:{start:0,max:3,label:pair('航道 · 1 引航 2 水轮 3 集雾','Route · 1 pilot 2 wheel 3 fog')},
      lit:{start:0,max:1,label:pair('灯塔已点亮','Beacon lit')},safe:{start:0,max:1,label:pair('船已归港','Ship home')}},
    devices:tasks,terrainWhen:[['tide','>=',1]],exit:[lit,eq('safe',1)],
    outgoing:{device:'tower',field:'lit',property:'beacon',label:pair('灯塔灯光','Beacon light'),
      statements:{zh:['灯塔没有亮','灯塔亮着'],en:['The beacon is dark.','The beacon is lit.']}}};
}
