// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const flag=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
const eq=(id,n)=>[id,'=',n];

function converter(key,kind,label,water,power,live){
  const [input,cost,output,gain]=water>0?['power',-power,'water',water]:['water',-water,'power',power];
  const zh=water>0?cost+' 电换 '+gain+' 水':cost+' 水换 '+gain+' 电';
  const en=water>0?cost+' charge for '+gain+' water':cost+' water for '+gain+' charge';
  return {key,kind,label,hint:pair(zh+'。接收方要有足够的空位。','Trade '+en+'. Leave enough room for the full yield.'),
    actions:[action([...live,[input,'>=',cost],[output,'<=',3-gain]],{},{water,power},
      '已用 '+zh+'。','Traded '+en+'.')]};
}

export function gardenPuzzle({seed,index,remembered,attempt=0,target}){
  // A carried device supplies its own state, never the discarded water.
  // Try both initial water levels with the existing price/recipe variants.
  const device=target?.journey==='exchange';
  const amount=device?2+((seed+index+Math.floor(attempt/16))%2):remembered.value;
  // An empty tank cannot buy the first charge. A rain collector spends
  // charge to add water first. Both economies then start with 1 or 2 water.
  const low=target?.reserve==='mix'&&amount<2;
  const second=target?.reserve==='mix'&&attempt>=16;
  // Reverse the economy as a whole. One machine is efficient but needs
  // two free slots. Its smaller counterpart can fit a nearly full tank.
  const wet=(seed+index+attempt)%2===1;
  // Switch the starting yield before trying smaller flower targets. With
  // one less charge, the opposite pair of prices still needs several trades.
  const gain=Math.floor(attempt/2)%2?1:2;
  const variant=Math.floor(attempt/4);
  const extra=wet===((low?amount+1:amount-1)===gain);
  const charge=low?(second?3:gain+1):(second&&gain>1?1:0);
  const change=gain-charge;
  const rain=[variant%2?2:3,Number(extra)];
  const sun=[Number(!extra),Math.floor(variant/2)%2?2:3];
  const live=[eq('sown',1),eq('bloom',0)];
  const bloom=(values,zh,en)=>action([...live,eq('water',values[0]),eq('power',values[1])],
    {bloom:1},{},zh+'开了。水电已锁定，可以去出口了。',en+' bloomed. Reserves locked. Head to the exit.');
  const label='花冠台 '+index,name='Bloom stand '+index;
  const goalZh='雨花要 '+rain[0]+' 水 '+rain[1]+' 电，光花要 '+sun[0]+' 水 '+sun[1]+' 电。';
  const goalEn='Rain needs '+rain[0]+' water and '+rain[1]+' charge. Light needs '+sun[0]+' water and '+sun[1]+' charge.';
  const devices=[
    {key:'seed',kind:'plant',label:pair('育苗床','Seed bed'),stateField:'sown',
      hint:device?pair('用 1 水换 '+change+' 电，启动育苗。','Trade 1 water for '+change+' charge to sprout a seed.'):
        low?pair('保留了 '+amount+' 格水。花 '+(-change)+' 电收集 1 水育苗。',
          'Start with '+amount+' water. Spend '+(-change)+' charge to collect 1 water and sow.'):
        pair('以继承的 '+amount+' 格水育苗，消耗 1 水产生 '+change+' 电。','Start with the inherited '+amount+' water. Spend 1 water to make '+change+' charge.'),
      actions:[action([eq('memory',remembered.value),eq('power',charge),eq('sown',0),eq('bloom',0)],{sown:1},{water:low?1:-1,power:change},
        '幼苗发芽了。调配水电，再到花冠台开花。','The seed sprouted. Balance water and charge, then visit the bloom stand.')]},
    converter('return','crank',pair('回流轮','Return wheel'),wet?-1:1,wet?1:-1,live),
    converter('boost','pump',pair('增压泵','Booster'),wet?2:-1,wet?-1:2,live),
    converter('bleed','valve',pair('泄压阀','Bleed valve'),wet?1:-2,wet?-2:1,live),
    {key:'flower',kind:'plant',label:pair(label,name),stateField:'bloom',
      hint:pair(goalZh+'配比正好时开花，水电不变。',goalEn+' Match either pair exactly. Blooming costs nothing.'),
      actions:[bloom(rain,'雨花','Rain'),bloom(sun,'光花','Light')]}
  ];
  return {programVersion:1,layout:'open',title:pair('雨电花房','Rainlight garden'),
    resources:{water:device?amount:0,power:charge},fields:{sown:flag('幼苗已发芽','Seed sprouted'),bloom:flag('花已绽放','In bloom')},
    intro:device?pair('调配水电，去花冠台开出一种花。','Balance your reserves and grow one flower at the bloom stand.'):
      pair('在育苗床播种，调配水电，去花冠台开出一种花。','Sow at the seed bed, balance your reserves, then grow one flower at the bloom stand.'),
    challenge:pair(goalZh+'每种资源上限 3 格。不能溢出，开花后余量不变。',goalEn+' Each resource caps at 3. No overflow. Blooming locks your reserves.'),
    devices,exit:[eq('bloom',1)],outgoing:{device:'flower',field:'bloom',property:'bloom',
      label:pair(label+'状态',name+' state'),statements:{zh:[label+'尚未开花',label+'已经开花'],en:[name+' has not bloomed.',name+' is in bloom.']}}};
}
