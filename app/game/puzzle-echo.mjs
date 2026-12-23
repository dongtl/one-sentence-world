// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const bit=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const eq=(field,value)=>[field,'=',value];
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
export const echoTitle=pair('回声灯塔','Echo lighthouse');

export function echoPuzzle({index,remembered,target},turns){
  const inherited=target?.deviceRoute==='echo';
  const name=inherited?'引航灯':'引航灯 '+index,english=inherited?'Harbor light':'Harbor light '+index;
  const transmit=eq('receive',0),receive=eq('receive',1);
  const catching=[eq('sent',1),eq('caught',0),receive];
  const lighting=[eq('caught',1),eq('lit',0)];
  return {programVersion:1,title:inherited?pair('回声接力','Echo relay'):{...echoTitle},layout:'open',resources:{water:2,power:2},
    intro:inherited?pair('用新带来的 3 号装置发信，在 4 号切到接收档，赶回 3 号收信，最后去 5 号点灯。','Send from your new device #3. Switch #4 to receive, hurry back to #3 to catch the echo, then light #5.'):
      pair('在灯塔发信，切到接收档，再回灯塔收信。最后点亮引航灯。',
      'Send from the lighthouse, switch to receive, return to catch the echo and light the harbor.'),
    challenge:pair('共 '+turns+' 拍，每步和每次操作都耗一拍。提前收信花 2 电，剩 1 拍免费。错过就切回发射档免费重发。收信后可直接点灯，或切回发射档换满水。',
      'You have '+turns+' beats. Every step and action takes one. Catch early for 2 power or on beat 1 for free. If you miss, switch to send for a free retry. After catching, light directly or switch back to refill water.'),
    fields:{sent:bit('已发信','Signal sent'),receive:bit('接收档','Receive mode'),caught:bit('已收到回声','Echo caught'),
      pulse:{start:0,max:turns,label:pair('回声余拍','Echo beats')},lit:bit('引航灯已亮','Harbor light lit')},
    timers:['pulse'],
    devices:[
      {key:'beacon',kind:'relay',label:pair('回声灯塔','Echo lighthouse'),stateField:'caught',
        hint:pair('发射档凭保留事实发信，1 水换 1 电。接收档在倒计时内收信。剩 1 拍时免费，可点「等待一回合」调整。归零后切回发射档重发。',
          'Send using the carried fact, trading 1 water for 1 power. In receive mode, catch before expiry. Use Wait to reach 1 for a free catch. At 0, switch to send and retry.'),
        actions:[
          action([eq('memory',remembered.value),eq('sent',0),transmit,['water','>=',1]],{sent:1,pulse:turns},{water:-1,power:1},
            inherited?'信号已发出。在 4 号切到接收档，赶回 3 号收信。':'信号已发出。切到接收档，返回灯塔收信。',
            inherited?'Signal sent. Switch #4 to receive and return to #3.':'Signal sent. Switch to receive and return to the lighthouse.'),
          action([eq('sent',1),eq('caught',0),transmit,eq('pulse',0)],{pulse:turns},{},
            '已免费重发，切到接收档再回来。','Signal resent for free. Switch to receive and return.'),
          action([...catching,eq('pulse',1)],{caught:1,pulse:0},{},
            '最后一拍收到回声，保住了满电！','Caught on the last beat. Your battery is full!'),
          action([...catching,['pulse','>=',2],['power','>=',2]],{caught:1,pulse:0},{power:-2},
            '提前收信，花掉 2 电。','Caught early for 2 power.')
        ]},
      {key:'antenna',kind:'switch',stateField:'receive',label:pair('天线换档杆','Antenna switch'),
        hint:pair('发射档才能发信，接收档才能收信。收信后，档位决定点灯时是否换水。',
          'Send and receive use opposite settings. After capture the setting determines whether lighting refills the tank.'),
        actions:[
          action([eq('lit',0),transmit],{receive:1},{},'切到接收档。','Switched to receive.'),
          action([eq('lit',0),receive],{receive:0},{},'切到发射档。','Switched to send.')
        ]},
      {key:'light',kind:'lamp',stateField:'lit',label:pair(name,english),
        hint:pair('收到回声后，接收档直接点灯。发射档点灯时，花 1 电换 2 水。','After capture, receive mode lights for free. Send mode trades 1 power for 2 water when lighting.'),
        actions:[
          action([...lighting,receive],{lit:1},{},'引航灯已亮，水电不变。','Harbor light lit. Reserves kept.'),
          action([...lighting,transmit,['power','>=',1]],{lit:1},{water:2,power:-1},'引航灯已亮，水箱已满。','Harbor light lit. Tank full.')
        ]}
    ],exit:[eq('lit',1)],outgoing:{device:'light',field:'lit',property:'lit',label:pair(name+'状态',english+' state'),
      statements:{zh:[name+'尚未点亮',name+'已经点亮'],en:[english+' is dark.',english+' is lit.']}}};
}
