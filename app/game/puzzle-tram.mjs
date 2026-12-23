// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const eq=(id,n)=>[id,'=',n];
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});

// At [1,1] the tank leaves exactly one approach. Even after a failed trip
// the next dispatch begins on [2,1]. Each desk is six or seven steps away.
const desks=[[7,3],[6,4],[7,4],[5,5]];
export function ticketDesk(live,stop){
  return {key:'stamp',kind:'lock',label:pair('验票台','Ticket desk'),at:[...desks[stop]],stateField:'arrived',
      hint:pair('提前验票可补满水、得 1 电。剩 1 拍验票可得满电，水量不变。','Stamp early for full water and 1 charge. At 1 beat get full charge and keep your water.'),
      actions:[act([...live,eq('clock',1)],{arrived:1,clock:0,power:3},{},'最后一拍，电池充满了！','Last beat! Battery full.'),
        act([...live,['clock','>=',2]],{arrived:1,clock:0,power:1,water:3},{},'提前验票，水箱已满。','Early stamp. Tank full.')]};
}
export function ticketFact(){
  return {device:'stamp',field:'arrived',property:'stamped',label:pair('车票状态','Ticket state'),
      statements:{zh:['车票尚未盖章','车票已经盖章'],en:['The ticket is unstamped.','The ticket is stamped.']}};
}

export function tramPuzzle({remembered,index,seed,attempt=0}){
  const amount=remembered.value,variant=index+seed+amount+attempt;
  const stride=2+Math.floor(attempt/5)%2;
  const goal=amount+4+variant%5,clock=9+(seed+index+attempt)%3;
  const fields={started:field(1,'电车已通电','Tram powered'),meter:field(goal,'发车刻度','Departure mark'),
    sent:field(1,'电车已发出','Tram dispatched'),clock:field(clock,'验票余拍','Ticket countdown'),arrived:field(1,'车票已验','Ticket stamped')};
  const open=[eq('started',1),eq('sent',0)],live=[eq('sent',1),eq('arrived',0)];
  const crank=when=>act([...open,...when],{},{meter:1},'手摇前进 1 格。','Cranked one mark forward.');
  const devices=[
    {key:'tram',kind:'relay',label:pair('发车站台','Platform'),at:[1,1],stateField:'sent',
      hint:pair('花 1 水把 '+amount+' 电转成起始刻度。至少用一次水压，到 '+goal+' 后回来发车。超时可免费重发。',
        'Spend 1 water to turn '+amount+' charge into the starting mark. Boost at least once. Return at '+goal+' to dispatch. Retry free on expiry.'),
      actions:[
        act([eq('memory',amount),eq('started',0)],{started:1,meter:amount,power:0},{water:-1},
          '起始刻度 '+amount+'。用水压和手摇调到 '+goal+'。','Starting mark '+amount+'. Boost and crank to '+goal+'.'),
        act([...open,eq('meter',goal),['water','<=',1]],{sent:1,clock},{},'发车！去 6 号验票台。','All aboard! Reach ticket desk #6.'),
        act([...live,eq('clock',0)],{clock},{},'电车重新出发，水电不变。','Dispatched again at no cost.')
      ]},
    {key:'slow',kind:'crank',label:pair('手摇轮','Hand crank'),at:[3,3],
      hint:pair('免费前进 1 格。首次水压前会为它留出 '+stride+' 格。',
        'Advance one mark for free. Leave '+stride+' marks for your first boost.'),
      // Protect the initial boost. Cranking alone cannot strand the player.
      actions:[crank([eq('water',2),['meter','<=',goal-stride-1]]),crank([['water','<=',1],['meter','<=',goal-1]])]},
    {key:'jump',kind:'pump',label:pair('水压推杆','Hydraulic boost'),at:[3,1],
      hint:pair('每次花 1 水前进 '+stride+' 格，不能超过 '+goal+'。','Spend 1 water to advance '+stride+' marks. Stop at or below '+goal+'.'),
      actions:[act([...open,['meter','<=',goal-stride],['water','>=',1]],{},{meter:stride,water:-1},
        '水压前进 '+stride+' 格。','Boosted by '+stride+' marks.')]},
    ticketDesk(live,variant%desks.length)
  ];
  return {programVersion:1,title:pair('末班电车','Last tram'),layout:'open',
    intro:pair('在 3 号通电。把刻度从 '+amount+' 调到 '+goal+'，回 3 号发车，赶去 6 号验票。',
      'Power up at #3. Move from '+amount+' to '+goal+', return to #3 to dispatch, then reach #6.'),
    challenge:pair('手摇 +1，水压 +'+stride+'。至少用一次水压。发车后有 '+clock+' 拍，早验补满水，剩 1 拍验票充满电。可用「等待一回合」对拍，超时回站台免费重发。',
      'Crank +1 or boost +'+stride+'. Boost at least once. You have '+clock+' beats after dispatch. Stamp early for full water or use Wait to stamp at 1 for full charge. Return to the platform for a free retry.'),
    resources:{water:3,power:0},fields,devices,timers:['clock'],exit:[eq('arrived',1)],
    outgoing:ticketFact()};
}
