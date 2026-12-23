// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const bit=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const eq=(key,value)=>[key,'=',value];
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
const inherited=eq('memory',1);

export function bloomPuzzle(context){
  return context.target.factRoute==='timed'?pollen(context):winter(context);
}

// Both beds are reachable directly from the flower. The dew bed keeps
// the clock running. Sun first means a second pickup, but saves water.
function pollen({index,seed,attempt=0}){
  const turns=9+((seed+index+attempt)%4);
  const title=pair('风中授粉','Windborne pollen');
  const name='蜜罐 '+index,jar='Honey jar '+index;
  const fresh=['pollen','>=',1],done=[eq('dew',1),eq('sun',1),eq('sealed',0)];
  const pick=id=>act([inherited,eq('pollen',0),eq(id,0)],{pollen:turns},{},
    '花粉能保鲜 '+turns+' 回合。趁新鲜给花床授粉。','Pollen lasts '+turns+' turns. Pollinate a bed before it fades.');
  // The two gauges precede this fixed cast. Use their map numbers in
  // timed directions so an inherited namesake cannot misdirect a player.
  const devices=[
    {key:'flower',kind:'memory',hint:pair('采集花粉。过期后可免费再采，已经授粉的花床不受影响。',
      'Gather pollen. Pick more for free when it expires. Pollinated beds stay pollinated.'),actions:[pick('dew'),pick('sun')]},
    {key:'dew',kind:'plant',at:[3,3],stateField:'dew',label:pair('露花床','Dew bed'),
      hint:pair('先来这里消耗 1 水，花粉还能继续用。第二站免费。','First costs 1 water and preserves pollen. Second is free.'),
      actions:[act([fresh,eq('dew',0),eq('sun',0),['water','>=',1]],{dew:1},{water:-1},
        '露花已开，趁花粉新鲜去 5 号花床。','Dew bloomed. Reach bed #5 before the pollen fades.'),
        act([fresh,eq('dew',0),eq('sun',1)],{dew:1,pollen:0},{},'两床花都开了。','Both beds are in bloom.')]},
    {key:'sun',kind:'plant',at:[6,3],stateField:'sun',label:pair('日花床','Sun bed'),
      hint:pair('先来这里消耗 1 电，用完花粉，需要再采。第二站免费。','First costs 1 charge and uses all pollen. Pick more. Second is free.'),
      actions:[act([fresh,eq('sun',0),eq('dew',0),['power','>=',1]],{sun:1,pollen:0},{power:-1},
        '日花开了，回 3 号再采一次花粉。','Sun bloomed. Gather fresh pollen at #3.'),
        act([fresh,eq('sun',0),eq('dew',1)],{sun:1,pollen:0},{},'两床花都开了。','Both beds are in bloom.')]},
    {key:'nectar',kind:'crank',at:[3,5],stateField:'mixed',label:pair('蜜露轮','Nectar wheel'),
      hint:pair('两床都开花后，可选一次。花 1 格较多的资源，把较少的补满。','Optional after both beds bloom. Spend 1 of the larger reserve to fill the smaller one.'),
      actions:[act([...done,eq('mixed',0),eq('water',1),eq('power',2)],{mixed:1},{water:2,power:-1},'水箱已满。','Water refilled.'),
        act([...done,eq('mixed',0),eq('water',2),eq('power',1)],{mixed:1},{water:-1,power:2},'电池已满。','Charge refilled.')]},
    {key:'jar',kind:'lock',at:[7,5],stateField:'sealed',label:pair(name,jar),
      hint:pair('给两床花授粉后，各用 1 水 1 电封蜜。','After pollinating both beds, seal the jar for 1 water and 1 charge.'),
      actions:[act([...done,['water','>=',1],['power','>=',1]],{sealed:1},{water:-1,power:-1},'蜜罐封好了。','Honey sealed.')]}
  ];
  return {programVersion:1,title,layout:'open',resources:{water:2,power:2},timers:['pollen'],
    intro:pair('从上一关的花采粉，给两床花授粉，再封蜜。','Gather pollen from your saved flower, pollinate both beds and seal the honey.'),
    challenge:pair('花粉保鲜 '+turns+' 回合。先去 4 号花床耗 1 水，能一趟完成。先去 5 号花床耗 1 电，要再采一次。封蜜前可转动 6 号轮调配余量。',
      'Pollen lasts '+turns+' turns. Bed #4 first costs 1 water for a single trip. Bed #5 first costs 1 charge and needs a second batch. Wheel #6 can rebalance supplies before sealing.'),
    fields:{dew:bit('露花已开','Dew in bloom'),sun:bit('日花已开','Sun in bloom'),mixed:bit('已调配蜜露','Nectar mixed'),
      sealed:bit('已封蜜','Honey sealed'),pollen:{start:0,max:turns,label:pair('花粉保鲜','Fresh pollen')}},
    devices,exit:[eq('sealed',1)],outgoing:{device:'jar',field:'sealed',property:'honey',label:pair(name+'状态',jar+' state'),
      statements:{zh:[name+'尚未封好',name+'已经封好'],en:[jar+' is open.',jar+' is sealed.']}}};
}

// Water is drained at harvest. The seed must survive the winter on its
// own, so keeping a resource instead cannot fund the second season.
function winter({index,seed,attempt=0}){
  const name='种子匣 '+index,box='Seed vault '+index;
  const supply=2+(seed+index+attempt)%2;
  const ready=[eq('stored',1),eq('soaked',0),['water','>=',3]];
  const devices=[
    {key:'flower',kind:'memory',hint:pair('用全部 3 水让花结籽。带着种子去装匣。','Spend all 3 water to set seed. Store the seeds in the vault.'),
      actions:[act([inherited,eq('picked',0),eq('water',3)],{picked:1},{water:-3},'花已结籽，趁霜冻前装匣。','Seeds ready. Store them before the frost.')]},
    {key:'vault',kind:'lock',stateField:'stored',label:pair(name,box),
      hint:pair('装好种子，再用一句话过冬。开春浸种需要满水。','Store the seeds, then keep a single fact through winter. Spring soaking needs full water.'),
      actions:[act([eq('picked',1),eq('stored',0)],{stored:1},{},'种子入匣了。保留哪句话能让春天既有种子又有满水？','Seeds stored. Which fact gives you both seeds and a full tank in spring?')]},
    {key:'heater',kind:'lamp',stateField:'warm',label:pair('暖床灯','Bed warmer'),
      hint:pair('开春后可用 '+supply+' 电预热，浸种少花 1 水。','In spring, spend '+supply+' charge to save 1 water when soaking.'),
      actions:[act([...ready,eq('warm',0),['power','>=',supply]],{warm:1},{power:-supply},'暖床已经预热。','Bed warmed.')]},
    {key:'basin',kind:'pump',stateField:'soaked',label:pair('浸种池','Soaking pool'),
      hint:pair('开春时要有种子和满水。冷浸花 2 水，预热后花 1 水。','Needs stored seed and full water. Cold soak costs 2 water, warm soak costs 1.'),
      actions:[act([...ready,eq('warm',0)],{soaked:1},{water:-2},'冷浸完成，去育苗。','Cold soak complete. Plant the seeds.'),
        act([...ready,eq('warm',1)],{soaked:1},{water:-1},'温浸完成，去育苗。','Warm soak complete. Plant the seeds.')]},
    {key:'bed',kind:'plant',stateField:'grown',label:pair('春苗圃','Spring nursery'),
      hint:pair('浸种后用 1 水培育春苗。','Spend 1 water after soaking to grow the new seedlings.'),
      actions:[act([eq('soaked',1),eq('grown',0),['water','>=',1]],{grown:1},{water:-1},'新苗越冬成功。','The seedlings survived the winter.')]}
  ];
  return {programVersion:1,title:pair('霜夜留种','Seeds through winter'),layout:'gallery',resources:{water:3,power:supply},
    intro:pair('让带来的花结籽，装匣过冬。开春后浸种，培育新苗。','Collect seeds from the saved flower and store them for winter. Soak and plant them in spring.'),
    challenge:pair('结籽耗尽水，浸种却要满水。用「保留一句话」重置过冬。开春后可选择直接冷浸，或开灯省水。','Harvest drains the tank, but soaking needs it full. Keep one fact through a winter reset. In spring, soak directly or use the warmer to save water.'),
    fields:{picked:bit('花已结籽','Seeds ready'),stored:bit('种子已入匣','Seeds stored'),warm:bit('暖床已预热','Bed warmed'),
      soaked:bit('浸种完成','Seeds soaked'),grown:bit('春苗已长出','Seedlings grown')},devices,exit:[eq('grown',1)],
    outgoing:{device:'vault',field:'stored',property:'seeds',label:pair(name+'状态',box+' state'),
      statements:{zh:[name+'是空的',name+'已存有种子'],en:[box+' is empty.',box+' holds seeds.']}}};
}
