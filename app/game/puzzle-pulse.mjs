// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const bit=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const eq=(key,value)=>[key,'=',value];
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

// Each row leaves two spare turns direct and one via the relay. The
// transmitter has just one approach, so a retry starts at the same tile.
// Layout, direct receiver, relay, far receiver, signature, signal lifetime.
const sites=[
  ['open',[7,4],[3,5],[5,2],[5,1],10],
  ['ring',[7,3],[1,3],[5,5],[7,2],9],
  ['split',[6,3],[2,4],[4,5],[5,1],8],
  ['open',[5,5],[3,4],[7,3],[6,1],9],
  ['ring',[7,2],[1,3],[4,5],[5,2],8],
  ['split',[6,1],[3,5],[5,4],[5,1],10]
];

export function pulseSites(seed,attempt=0){
  const [layout,direct,relay,far,seal,turns]=sites[(seed+attempt)%sites.length];
  return {layout,deviceSlots:[[1,1],direct,relay,far,seal].map(at=>[...at]),turns};
}

export function pulsePuzzle({seed,attempt=0}){
  const {layout,deviceSlots:[send,direct,relay,far,seal],turns}=pulseSites(seed,attempt);
  const waterFirst=(seed+Math.floor(seed/sites.length))%2===0;
  const pending=[eq('short',0),eq('long',0)];
  const live=[['clock','>=',1],...pending];
  const receive=(key,at,water)=>{
    const via=key==='long';
    return {key,at,kind:water?'pump':'lamp',stateField:key,
      label:water?pair('雨港收报站','Rain Port'):pair('雷塔收报站','Thunder Tower'),
      hint:via?pair('先用 5 号中继，再趁信号还在时收报。','Use relay #5 first. Receive before the signal fades.'):
        pair('直送线路。中继前趁信号还在时收报。','Receive a live signal directly before using the relay.'),
      actions:[act([...live,eq('via',Number(via))],{[key]:1,clock:0},water?{water:1,power:-1}:{power:1,water:-1},
        (water?'雨港送来清水。':'雷塔送来电力。')+'到 7 号签收。',
        (water?'Water from Rain Port.':'Power from Thunder Tower.')+' Sign at #7.')]};
  };
  const sign=id=>act([eq(id,1),eq('signed',0)],{signed:1},{},'回执已盖章。去出口选一句话。','Stamped. Choose a sentence at the exit.');
  return {programVersion:1,title:pair('风暴邮局','Storm Post'),layout,resources:{water:2,power:0},timers:['clock'],
    intro:pair('风暴将至，只够送一封电报。向雨港要水，还是向雷塔要电？','One message before the storm. Ask Rain Port for water or Thunder Tower for power?'),
    challenge:pair('用满电在 3 号发报。直送 4 号，或经 5 号中继给 6 号。移动和操作各花一回合，收报后到 7 号签收。过期可回 3 号免费重发。',
      'Start at #3 on full charge. Deliver to #4 or relay through #5 to #6. Each step or operation takes a turn. Sign at #7 after delivery. Retry free at #3 after expiry.'),
    fields:{sent:bit('已发报','Sent'),via:bit('中继接通','Relay used'),short:bit('直送成功','Direct delivery'),
      long:bit('中继送达','Relay delivery'),signed:bit('已签收','Signed'),clock:{start:0,max:turns,label:pair('信号剩余','Signal left')}},
    devices:[
      {key:'send',kind:'console',at:send,stateField:'sent',label:pair('发报台','Transmitter'),
        hint:pair('满电启动，消耗 1 电。信号消失后可免费重发并重选线路。','Start on full charge. Spend 1 charge once. After expiry send again for free and choose either line.'),
        actions:[act([eq('memory',3),eq('sent',0)],{sent:1,clock:turns},{power:-1},
          '信号发出。去 4 号直送或去 5 号中继。','Signal live. Go to #4 directly or use relay #5.'),
          act([eq('sent',1),eq('clock',0),...pending],{clock:turns,via:0},{},
            '重发成功，两条线路都可用。','Signal restored. Both lines are open.')]},
      receive('short',direct,waterFirst),
      {key:'relay',kind:'relay',at:relay,stateField:'via',label:pair('山脊中继','Ridge relay'),
        hint:pair('切到中继会关闭直送线路。接通后去 6 号。','Switching closes the direct line. Go to #6 next.'),
        actions:[act([...live,eq('via',0)],{via:1},{},'中继接通。趁信号还在去 6 号收报。','Relay on. Receive at #6 before the signal fades.')]},
      receive('long',far,!waterFirst),
      {key:'seal',kind:'lock',at:seal,label:pair('回执印章','Receipt stamp'),
        hint:pair('任一线路送达后盖章。签收不限回合。','Stamp after either delivery. No time limit for signing.'),
        actions:[sign('short'),sign('long')]}
    ],exit:[eq('signed',1)],outgoing:{device:'seal',field:'signed',property:'signed',label:pair('电报回执','Telegram receipt'),
      statements:{zh:['电报尚未签收','电报已经签收'],en:['The telegram is unsigned.','The telegram is signed.']}}};
}
