// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {validateCarriedFact} from './schema.mjs';
const pair=(zh,en)=>({zh,en});
// In an exchange crossing the lift leaves 1/1. Convert before
// crossing to keep charge, or bring condensed water back for a smaller trade.
// Each order has a single exchange, even if the player revisits the shore.
export function recoveryCrossing(context,allowRecall=true){
  const draft=synthesizeCrossingPuzzle(context,{exchange:!allowRecall});
  const [lift,far,shore]=draft.devices;
  const route=draft.fields.route?[['route','=',1]]:[];
  const operation=(built,water,power,add,zh,en)=>({
    when:[['bridge','=',1],['built','=',built],['water','=',water],['power','=',power]],
    set:{},add,text:pair(zh,en)
  });
  if(allowRecall){
    // While only one bank has acted the lift can recall the shipment.
    // Recover exactly the post-opening reserves, with no extra income.
    lift.hint=pair('开闸后，若只操作了兑换或校准其中一台，可回这里撤回这批货，重新选顺序。',
      'Open the canal. After either exchange or calibration alone, recall the batch here to choose a different order.');
    for(const [built,water,power] of [[0,0,3],[1,3,0]]){
      const recall=operation(built,water,power,{},'已撤回，恢复到开闸后的 1 水 1 电。','Batch recalled. Restored 1 water and 1 charge.');
      recall.set={built:0,...(draft.fields.inspected?{inspected:0}:{}),water:1,power:1};
      lift.actions.push(recall);
    }
  }else{
    draft.intro=pair('两岸各操作一次，先做的那边多产一格。交付要花 1 水 1 电。',
      'Use each bank once. The first supplies one extra unit. Delivery costs 1 water and 1 charge.');
    lift.hint=pair('用带来的装置开闸，余下 1 水 1 电。可以先去任意一岸。',
      'Open the canal with the carried device. You will have 1 water and 1 charge. Start on either bank.');
  }
  shore.hint=pair('只能兑换一次。校准前用 1 水换 2 电，校准后用 1 水换 1 电。',
    'Exchange once. Spend 1 water for 2 charge before calibration or for 1 charge afterwards.');
  shore.actions=[
    operation(0,1,1,{water:-1,power:2},'已换到 2 电，去对岸校准回收水。','Gained 2 charge. Calibrate across the canal to recover water.'),
    operation(1,3,0,{water:-1,power:1},'已换到 1 电，回对岸完成交付。','Gained 1 charge. Return across the canal to finish.')
  ];
  far.hint=pair('校准消耗 1 电。先校准回收 2 水，先兑换回收 1 水。'+(route.length?'需要 B 档。':''),
    'Calibrate for 1 charge. Recover 2 water if you calibrate first, or 1 after exchanging.'+(route.length?' Requires B.':''));
  far.actions=[
    operation(0,1,1,{power:-1,water:2},'回收了 2 水。回近岸兑换一次。','Recovered 2 water. Return to the shore to exchange once.'),
    operation(0,0,3,{power:-1,water:1},'回收了 1 水。交付后能留 1 电。','Recovered 1 water. Delivery will leave 1 charge.')
  ];
  for(const action of far.actions){
    action.when.push(...route);
    action.set.built=1;
  }
  draft.challenge=pair('近岸 5 号用水换电，对岸 4 号用电换水。先操作的给 2 格，后操作的给 1 格。'+
    (route.length?'6 号控制信号，校准用 B 档，开渡口用 A 档。':'')+
    (draft.fields.inspected?'交付前在对岸验证信号。':'')+(allowRecall?'只完成一岸时，可回 3 号撤回。':'想改顺序，可撤销上一步。'),
    '#5 trades water for charge. Across the canal, #4 trades charge for water. The first gives 2 units, the other gives 1.'+
    (route.length?' Use #6 to select B for calibration and A for delivery.':'')+
    (draft.fields.inspected?' Verify the signal before delivery.':'')+(allowRecall?' Recall at #3 after the first job.':' Undo to change your order.'));
  return draft;
}

export function synthesizeCrossingPuzzle({index,seed,remembered,target,attempt=0},{exchange=false}={}){
  const fact=validateCarriedFact(remembered),other=fact.definition.type==='resource'?fact.definition.field:'water',fund=other==='water'?'power':'water';
  const gated=Boolean(target.factRoute);
  const connected=gated?[['bridge','=',1]]:[];
  const amount=fact.value+' '+(other==='water'?'water':'charge');
  const supplied=gated&&fact.definition.type==='resource';
  const zh=id=>id==='water'?'水':'电',en=id=>id==='water'?'water':'power',staged=target.minInteractions>=4||target.tags.includes('ordering'),timed=target.tags.includes('timed'),routing=target.tags.includes('routing');
  const cost=1+(attempt%2),gain=cost+1,calibrationCost=1+((attempt>>>1)%2);
  const fields={bridge:{start:0,max:1,label:pair('水道已连通','Canal connected')},built:{start:0,max:1,label:pair('彼岸装置已校准','Far-side device calibrated')},complete:{start:0,max:1,label:pair('渡口封印已开启','Crossing seal open')}};
  if(staged)fields.inspected={start:0,max:1,label:pair('彼岸信号已验证','Far-side signal verified')};
  if(timed)fields.window={start:0,max:12,label:pair('校验窗口','Verification window')};
  if(routing)fields.route={start:0,max:1,label:pair('近岸信号档位','Near-shore signal mode')};
  const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)}),clock=timed?[['window','>=',1]]:[],mode=value=>routing?[['route','=',value]]:[];
  const theme=[['潮汐','Tidal'],['镜湖','Mirror-lake'],['雾港','Mist-harbor'],['折光','Prismatic']][(seed+index+attempt)%4];
  const label=theme[0]+(exchange?'交付台':'渡口 '+index),labelEn=theme[1]+(exchange?' delivery station':' crossing '+index);
  const devices=[
    {key:'sluice',kind:'relay',label:pair('水道升降机','Canal lift'),hint:pair('凭继承事实消耗一格'+zh(fund)+'连通水道。','Use the carried fact and one '+en(fund)+' to connect the canal.'),at:[3,3],stateField:'bridge',
      actions:[act([['memory','=',fact.value],['bridge','=',0],[fund,'>=',1]],{bridge:1},{[fund]:-1},
        gated?(supplied?'保留的 '+fact.value+' 格'+zh(other)+'符合条件。':'')+'消耗 1 格'+zh(fund)+'接通水道，岸边平衡器已启用。':'水道已连通，可走向彼岸。',
        gated?(supplied?'Matched '+amount+'. ':'')+'Spent 1 '+en(fund)+' to open the canal. The shore balancer is now available.':'The canal is connected. Cross to the far side.')]},
    {key:'far_station',kind:'console',label:pair('彼岸校准台','Far-side calibrator'),hint:pair('在彼岸消耗 '+calibrationCost+' 格'+zh(fund)+'完成校准。','On the far side, spend '+calibrationCost+' '+en(fund)+' to calibrate.'),at:[5,3],stateField:'built',
      actions:[act([['bridge','=',1],['built','=',0],[fund,'>=',calibrationCost],...mode(1)],{built:1,...(timed?{window:12}:{})},{[fund]:-calibrationCost},'彼岸校准完成。','Far-side calibration completed.')]},
    {key:'balancer',kind:'valve',label:pair('岸边资源平衡器','Shore resource balancer'),
      hint:pair((gated?'水道连通后才能兑换。':'')+'用 '+cost+' 格'+zh(fund)+'换 '+gain+' 格'+zh(other)+'，或用一格'+zh(other)+'换一格'+zh(fund)+'。容量三格。',
        (gated?'Connect the canal first. ':'')+'Exchange '+cost+' '+en(fund)+' for '+gain+' '+en(other)+', or one '+en(other)+' for one '+en(fund)+'. Capacity is 3.'),at:[2,3],
      actions:[act([...connected,[fund,'>=',cost],[other,'<=',2]],{},{[fund]:-cost,[other]:gain},'完成正向交换。','Forward exchange completed.'),
        act([...connected,[other,'>=',1],[fund,'<=',2]],{},{[other]:-1,[fund]:1},'完成反向交换。','Reverse exchange completed.')]}
  ];
  if(routing)devices.push({key:'selector',kind:'switch',label:pair('近岸信号换向器','Near-shore signal selector'),hint:pair('校准需要 B 档，开启渡口需要 A 档；换向器留在近岸。','Calibration needs B; opening the crossing needs A. This selector stays on the near shore.'),at:[3,5],stateField:'route',actions:[
    act([['route','=',0]],{route:1},{},'切到 B 档。','Route B selected.'),act([['route','=',1]],{route:0},{},'切回 A 档。','Route A selected.') ]});
  if(staged)devices.push({key:'inspector',kind:'console',label:pair('彼岸信号验证器','Far-side signal verifier'),hint:pair('校准后验证彼岸信号。','Verify the far-side signal after calibration.'),at:[6,5],stateField:'inspected',
    actions:[act([['built','=',1],['inspected','=',0],...clock],{inspected:1},{},'信号已验证。','The signal is verified.')]});
  devices.push({key:'seal',kind:'lock',label:pair(label,labelEn),hint:pair('彼岸工作完成后，各用一格水电打开渡口。','After the far-side work, spend one water and one power to open the crossing.'),at:[7,3],stateField:'complete',
    actions:[act([[staged?'inspected':'built','=',1],['complete','=',0],['water','>=',1],['power','>=',1],...mode(0),...clock],{complete:1},{water:-1,power:-1},'渡口已打开。','The crossing opens.')]});
  return {programVersion:1,title:exchange?pair(theme[0]+'互供站',theme[1]+' exchange'):pair(theme[0]+'彼岸',theme[1]+' far shore'),
    intro:pair('先让水道连通，带着合适的资源到彼岸完成任务。','Connect the canal, then bring the right resource balance to the far-side task.'),
    challenge:pair('继承事实控制水道。平衡器留在近岸，校准台和渡口在彼岸；计算资源后再跨越水面，必要时返回近岸交换。',
      'The carried fact controls the canal. The balancer stays on the near shore; calibration and the exit are across the water. Plan resources before crossing, or return to exchange them.'),
    resources:{[other]:1,[fund]:target.tags.includes('exchange')?2:3},fields,devices,layout:'canal',terrainWhen:[['bridge','=',1]],exit:[['complete','=',1]],...(timed?{timers:['window']}:{}),
    outgoing:{device:'seal',field:'complete',property:'connected',label:pair(label+'状态',labelEn+' state'),
      statements:{zh:[label+'尚未连通',label+'已经连通'],en:[labelEn+' is disconnected.',labelEn+' is connected.']}}};
}
