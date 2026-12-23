// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const eq=(field,n)=>[field,'=',n];
const bit=(zh,en,start=0)=>({start,max:1,label:pair(zh,en)});
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
const live=[eq('ray',1),eq('done',0)];
const flip=(field,left,right)=>[0,1].map(n=>action([...live,eq(field,n)],{[field]:1-n},{},...(n?left:right)));

// The corner mirrors share one axle. An eastbound ray reaches the top
// face exactly when a southbound ray would miss the left face.
export function prismPuzzle({seed}){
  const x=3+((seed>>>2)%2),b=5+((seed>>>3)%2),y=3+((seed>>>4)%3);
  const start=(seed>>>1)%2;
  const steer=flip('turn',['光束向右。','Beam travels east.'],['光束向下。','Beam travels south.']);
  const linked=()=>flip('pair',['上镜朝上，左镜朝右。','Upper mirror points up. Left points right.'],
    ['上镜朝下，左镜朝左。','Upper mirror points down. Left points left.']);
  const north=[...live,eq('turn',0),eq('pair',1)],west=[...live,eq('turn',1),eq('pair',0)];
  const full=[eq('water',3),eq('power',3)];
  const corner=pair('两面镜子共用一根轴。转动任一面，两面都会转。转错可以免费转回来。',
    'Both mirrors share one axle. Turn either to move both. Turn back for free.');
  return {programVersion:1,layout:'open',title:pair('双面棱镜','Two faces of the prism'),
    intro:pair('用上一关的灯塔，从上方和左侧分别照亮棱镜。','Use the lighthouse you saved to light the prism from above and from the left.'),
    challenge:pair('打开 3 号灯罩。4 号选择光路，5、6 号联动。光线抵达 7 号后，在棱镜上收光。先照上面耗 2 水，先照左面耗 2 电。另一面免费。',
      'Open #3. Steer with #4. Mirrors #5 and #6 turn together. Catch each beam at #7. Top first costs 2 water, left first costs 2 charge. The second face is free.'),
    resources:{water:3,power:3},
    fields:{ray:bit('灯罩已打开','Shutter open'),turn:bit('转向 · 0 右 1 下','Beam · 0 right 1 down',start),
      pair:bit('联动镜 · 0 左面 1 上面','Mirrors · 0 left 1 top',start),done:bit('棱镜蓄光','Prism charged')},
    devices:[
      {key:'source',kind:'memory',hint:pair('打开灯罩，让继承的灯光照向转向镜。','Open the shutter to direct the inherited light to the steering mirror.'),
        actions:[action([eq('memory',1),eq('ray',0),eq('done',0)],{ray:1},{},'灯罩已打开。沿光束找到需要转动的镜子。','Shutter open. Follow the beam to the mirrors.')]},
      {key:'split',kind:'switch',at:[x,1],stateField:'turn',label:pair('转向镜','Steering mirror'),
        hint:pair('向右照上镜，向下照左镜。切换方向免费。','Aim right for the upper mirror or down for the left mirror. Switching is free.'),actions:steer},
      {key:'upper',kind:'crank',at:[b,1],stateField:'pair',label:pair('联动上镜','Upper mirror'),hint:corner,actions:linked()},
      {key:'left',kind:'crank',at:[x,y],stateField:'pair',label:pair('联动左镜','Left mirror'),hint:corner,actions:linked()},
      {key:'glass',kind:'lamp',at:[b,y],stateField:'done',label:pair('双面聚光棱镜','Twin prism'),
        hint:pair('两面各收光一次。首次从上方收光用水冷却，从左侧收光用电稳压。第二次免费。',
          'Catch each face once. Top first uses water for cooling. Left first uses charge for stability. Second is free.'),
        actions:[
          action([...north,...full],{},{water:-2},'上面已收光。再从左侧照亮棱镜。','Top charged. Light the left face next.'),
          action([...west,...full],{},{power:-2},'左面已收光。再从上方照亮棱镜。','Left charged. Light the top face next.'),
          action([...north,eq('power',1),eq('water',3)],{done:1},{},'双面已亮，水箱仍满。','Both faces lit. Full tank saved.'),
          action([...west,eq('water',1),eq('power',3)],{done:1},{},'双面已亮，电池仍满。','Both faces lit. Full charge saved.')]},
    ],
    exit:[eq('ray',1),eq('done',1)],
    outgoing:{device:'glass',field:'done',property:'prism',label:pair('棱镜状态','Prism status'),
      statements:{zh:['棱镜尚未集齐两束光','棱镜两面都亮了'],en:['The prism still needs light.','Both faces of the prism are lit.']}}};
}
