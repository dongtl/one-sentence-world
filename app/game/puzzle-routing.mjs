// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// A return-path grammar: route A -> B -> A and resource allocation matter.
export function synthesizeRoutingPuzzle({index,seed,remembered,target,attempt=0}){
  const fact=remembered,carried=fact.definition.field;
  const gated=Boolean(target.factRoute),ready=gated?[['primed','=',1]]:[];
  const supplied=gated&&fact.definition.type==='resource';
  const fund=['water','power'].includes(carried)&&fact.value===0?(carried==='water'?'power':'water'):
    ((seed+attempt)%2?'power':'water');
  const other=fund==='water'?'power':'water',zh=id=>id==='water'?'水':'电',en=id=>id==='water'?'water':'power';
  const pair=(zh,en)=>({zh,en}),timed=target.tags.includes('timed'),clock=10+(attempt%3);
  const field=(start,max,zh,en)=>({start,max,label:pair(zh,en)});
  const fields={route:field(0,1,'镜路档位（0=A，1=B）','Mirror route (0=A, 1=B)'),
    primed:field(0,1,'入射镜已蓄能','Incident mirror charged'),reflected:field(0,1,'折返光已捕获','Return beam captured'),
    done:field(0,1,'折光封印已开启','Prism seal open')};
  if(timed)fields.window=field(0,clock,'反射窗口倒计时','Reflection window');
  const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
  const device=(key,kind,zh,en,hint,hintEn,actions,stateField)=>({key,kind,label:pair(zh,en),hint:pair(hint,hintEn),actions,...(stateField?{stateField}:{})});
  const cost=1+(attempt%2),gain=1+(Math.floor(attempt/2)%2);
  const devices=[
    device('mirror_route','switch','镜路换向器','Mirror route selector','在 A（0）、B（1）镜路间切换。封印只响应 A 线。',
      'Switch between mirror routes A (0) and B (1). The seal only responds to A.',[
        action([['route','=',0]],{route:1},{},'光路切到 B。','Route B selected.'),
        action([['route','=',1]],{route:0},{},'光路切回 A。','Route A selected.')],'route'),
    device('incident_mirror','relay','入射镜','Incident mirror',
      'A 线下，凭保留的事实消耗 1 格'+zh(fund)+'蓄能，返还 1 格'+zh(other)+'。'+(timed?'开启 '+clock+' 回合反射窗口。':''),
      'On A, use the carried fact and spend 1 '+en(fund)+' to charge; recover 1 '+en(other)+'.'+(timed?' Starts a '+clock+'-turn reflection window.':''),[
        action([['route','=',0],['memory','=',fact.value],['primed','=',0],[fund,'>=',1]],
          {primed:1,...(timed?{window:clock}:{})},{[fund]:-1,[other]:1},
          gated?(supplied?'保留的 '+fact.value+' 格'+zh(carried)+'符合条件。':'')+'消耗 1 格'+zh(fund)+'给入射镜蓄能，棱镜平衡器已启用。':'入射镜蓄能，准备切换光路。',
          gated?(supplied?'Matched '+fact.value+' '+(carried==='water'?'water':'charge')+'. ':'')+'Spent 1 '+en(fund)+' to charge the mirror. Prism exchanges are now available.':'Incident mirror charged. Prepare to change route.')],'primed'),
    device('return_mirror','frost','折返镜','Return mirror',
      'B 线且入射镜已蓄能时，消耗 1 格'+zh(other)+'捕获折返光，恢复 1 格'+zh(fund)+'。'+(timed?'须在窗口内完成。':''),
      'On B, with the incident mirror charged, spend 1 '+en(other)+' to capture the return beam and recover 1 '+en(fund)+'.'+(timed?' Finish within the window.':''),[
        action([['route','=',1],['primed','=',1],['reflected','=',0],[other,'>=',1],...(timed?[['window','>=',1]]:[])],
          {reflected:1},{[other]:-1,[fund]:1},'折返光已捕获。封印仍在 A 线。','Return beam captured. The seal is still on A.')],'reflected'),
    device('prism_seal','lock','折光封印 '+index,'Prism seal '+index,
      '回到 A 线，入射与反射均完成时，用 2 格'+zh(fund)+'和 1 格'+zh(other)+'开启封印。',
      'Return to A after charging and reflection. Spend 2 '+en(fund)+' and 1 '+en(other)+' to open the seal.',[
        action([['route','=',0],['primed','=',1],['reflected','=',1],['done','=',0],[fund,'>=',2],[other,'>=',1]],
          {done:1},{[fund]:-2,[other]:-1},'折光封印开启。','The prism seal opens.')],'done'),
    device('prism_balancer','valve','棱镜平衡器','Prism balancer',
      (gated?'先给入射镜蓄能。':'')+'A 线用 '+cost+' 格'+zh(fund)+'换 '+gain+' 格'+zh(other)+'，B 线用 1 格'+zh(other)+'换 1 格'+zh(fund)+'。容量三格。',
      (gated?'Charge the incident mirror first. ':'')+'On A exchange '+cost+' '+en(fund)+' for '+gain+' '+en(other)+'. On B exchange 1 '+en(other)+' for 1 '+en(fund)+'. Cap 3.',[
        action([...ready,['route','=',0],[fund,'>=',cost],[other,'<=',2]],{},{[fund]:-cost,[other]:gain},'棱镜完成 A 向交换。','Prism exchange A completed.'),
        action([...ready,['route','=',1],[other,'>=',1],[fund,'<=',2]],{},{[other]:-1,[fund]:1},'棱镜完成 B 向交换。','Prism exchange B completed.')])
  ];
  return {programVersion:1,title:pair('折光镜室','Prism return room'),
    intro:pair('镜室只有一束光。让它经过两条镜路，再带着合适的水电配比打开封印。',
      'One beam, two mirror routes. Return it to the seal with the right balance of water and power.'),
    challenge:pair('蓄能和捕获发生在不同镜路，封印只认 A 线。'+(gated?'蓄能后平衡器才会启动。':'')+'平衡器两种档位的交换不同。'+(timed?'在反射窗口结束前捕获折返光。':''),
      'Charging and capture require different routes, while the seal responds only to A. '+(gated?'Charging unlocks the balancer. ':'')+'The balancer trades differently on each route.'+(timed?' Catch the return beam before time runs out.':'')),
    resources:{[fund]:3,[other]:1+(attempt%3)},fields,devices,layout:['open','ring','split'][(seed+attempt)%3],
    ...(timed?{timers:['window']}:{}),exit:[['done','=',1]],outgoing:{device:'prism_seal',field:'done',property:'open',
      label:pair('折光封印状态','Prism seal state'),statements:{zh:['折光封印 '+index+'尚未开启','折光封印 '+index+'已经开启'],
        en:['Prism seal '+index+' is closed.','Prism seal '+index+' is open.']}}};
}
