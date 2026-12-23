// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const pair=(zh,en)=>({zh,en});
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const eq=(key,n)=>[key,'=',n];
const live=[eq('lit',1),eq('fired',0)];

// Opposite coats restore the reserves and advance the wheel by a+b.
// Each period is prime and a+b is not a multiple of it. Every color
// combination can reach every mark without losing the piece.
const wheels=[[5,1,2],[7,2,3],[7,1,3],[11,2,4],[7,1,4],[11,3,4],[5,1,3],[11,1,4]];
function glaze(key,kind,label,water,step,period){
  const mix=water>0?['1 电换 1 水','1 charge for 1 water']:['1 水换 1 电','1 water for 1 charge'];
  const text=pair(mix[0]+'，窑盘前进 '+step+' 格。','Trade '+mix[1]+'. Advance '+step+(step===1?' mark.':' marks.'));
  const spend=[water>0?'power':'water','>=',1];
  function coat(op,limit,move){
    return {when:[...live,spend,['dial',op,limit]],add:{water,power:-water,dial:move},set:{},text};
  }
  return {key,kind,label,hint:text,at:[water>0?3:5,3],
    actions:[coat('<=',period-step-1,step),coat('>=',period-step,step-period)]};
}

export function kilnPuzzle({remembered,seed,index,attempt=0}){
  const amount=remembered.value;
  const n=(seed+17*index+5*amount+attempt*13)>>>0;
  const [period,a,b]=wheels[n%wheels.length];
  // Pick goals by net change and paired coats. At least three coats
  // including both colors are needed, even at zero or full reserves.
  function recipe(water,extra){
    const delta=water-amount;
    const pairs=(delta===0?2:1)+extra;
    const mark=((Math.max(0,delta)+pairs)*a+(Math.max(0,-delta)+pairs)*b)%period;
    return {water,power:3-water,mark};
  }
  const blue=recipe(2+(n>>3&1),n>>5&1);
  let gold=recipe(n>>4&1,n>>6&1);
  if(gold.mark===blue.mark)gold=recipe(gold.water,1-(n>>6&1));
  function fire({mark,water,power},zh,en){
    return {when:[...live,eq('dial',mark),eq('water',water),eq('power',power)],set:{fired:1},add:{},
      text:pair(zh+'出窑。水电已锁定。',en+' fired. Reserves locked.')};
  }
  const target=({mark,water,power},zh,en)=>pair(zh+' '+mark+' 格、'+water+' 水 '+power+' 电',
    en+' at '+mark+' with '+water+' water and '+power+' charge');
  const cool=target(blue,'青瓷','Celadon'),warm=target(gold,'金瓷','Gold');
  const goals=pair(cool.zh+'。'+warm.zh+'。',cool.en+'. '+warm.en+'.');
  return {programVersion:1,title:pair('双釉窑','Twin glaze kiln'),layout:'open',
    intro:pair('在 3 号点火。选一件瓷器，让刻度和水电同时对上，回 3 号烧成。',
      'Light #3. Match the mark and reserves for either piece, then return to #3 to fire it.'),
    challenge:pair('4 号青釉 +'+a+'，5 号金釉 +'+b+'。过 '+(period-1)+' 回到 0。各上一次，水电不变，窑盘继续转。'+goals.zh,
      'Blue #4 adds '+a+', gold #5 adds '+b+'. After '+(period-1)+' comes 0. One coat of each restores your reserves and turns the wheel. '+goals.en),
    resources:{water:0,power:3-amount},fields:{lit:field(1,'窑火已点燃','Kiln lit'),dial:field(period-1,'窑盘','Kiln wheel'),
      fired:field(1,'瓷器已烧成','Piece fired')},
    devices:[
      {key:'kiln',kind:'frost',label:pair('双釉窑台','Glaze kiln'),at:[4,2],stateField:'fired',
        hint:pair('先点火。配好后回来烧成。'+goals.zh,'Light the kiln. Come back to fire. '+goals.en),
        actions:[{when:[eq('memory',amount),eq('power',3-amount),eq('lit',0),eq('fired',0)],set:{lit:1},add:{},
          text:pair('窑火已点燃。去 4 号或 5 号上釉。','Kiln lit. Apply a coat at #4 or #5.')},
          fire(blue,'青瓷','Celadon'),fire(gold,'金瓷','Gold')]},
      glaze('blue','pump',pair('青釉刷','Blue glaze'),1,a,period),
      glaze('gold','crank',pair('金釉刷','Gold glaze'),-1,b,period)
    ],
    exit:[eq('lit',1),eq('fired',1)],
    outgoing:{device:'kiln',field:'fired',property:'glazed',label:pair('瓷器状态','Ceramic finish'),
      statements:{zh:['这件瓷器尚未烧成','这件瓷器已经烧成'],en:['The ceramic piece is unfired.','The ceramic piece is fired.']}}};
}
