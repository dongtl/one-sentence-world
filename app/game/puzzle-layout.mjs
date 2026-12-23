// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

// Carried identities use the canonical definition, never the player's phrasing.
// No attempt number: a design patch sees the same floor as the original draft.
function randomFor({seed,index,remembered}){
  const {id,field}=remembered.definition;
  let state=(seed^Math.imul(index,2654435761))>>>0;
  for(const c of [id,field,remembered.value].join('/'))state=Math.imul(state^c.charCodeAt(0),16777619);
  return size=>{
    state=(state+0x9e3779b9)>>>0;
    let n=Math.imul(state^(state>>>16),0x21f0aaad);
    n=Math.imul(n^(n>>>15),0x735a2d97);
    return ((n^(n>>>15))>>>0)%size;
  };
}

function shuffle(items,random){
  for(let i=items.length-1;i>0;i--){
    const j=random(i+1);
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

const tile=(x,y)=>y*9+x;
const point=id=>[id%9,Math.floor(id/9)];
const neighbors=id=>[id-9,id+1,id+9,id-1];

// Plan each bank independently. Even with every slot occupied, all free
// tiles on that bank must connect without stepping on a ford or the exit.
// This also makes any subset of occupied slots safe.
function bank(left,openings,random){
  const fixed=left?[tile(1,1),tile(1,2),tile(2,5)]:[tile(7,1)];
  const clear=left?[tile(1,5),tile(1,4)]:[tile(6,1)];
  for(const y of openings)clear.push(tile(left?3:5,y));
  const cells=[];
  for(let y=1;y<=5;y++)for(let x=left?1:5;x<=(left?3:7);x++)cells.push(tile(x,y));
  const candidates=shuffle(cells.filter(id=>!clear.includes(id)&&!fixed.includes(id)),random);
  function connected(slots,walls){
    const floor=new Set(cells);
    for(const id of [...fixed,...slots,...walls])floor.delete(id);
    const reached=new Set([clear[0]]);
    for(const id of reached)for(const next of neighbors(id))if(floor.has(next))reached.add(next);
    return reached.size===floor.size&&[...fixed,...slots].every(id=>neighbors(id).some(n=>reached.has(n)));
  }
  // At most C(12,3) triples. On the left, blocking (3,4) can seal an
  // unused corner at (3,5), so close that recess as part of the wall.
  for(let i=0;i<candidates.length-2;i++)for(let j=i+1;j<candidates.length-1;j++)for(let k=j+1;k<candidates.length;k++){
    const slots=[candidates[i],candidates[j],candidates[k]];
    const walls=left&&slots.includes(tile(3,4))&&!slots.includes(tile(3,5))?[tile(3,5)]:[];
    if(!connected(slots,walls))continue;
    const limit=left?random(2):1+random(2);
    for(const id of candidates){
      if(walls.length>=limit)break;
      if(!slots.includes(id)&&!walls.includes(id)&&connected(slots,[...walls,id]))walls.push(id);
    }
    return {slots:slots.map(point),walls:walls.map(point)};
  }
  throw new Error('无法为通道安排可达装置');
}

export function floorPlan(layout,context){
  if(layout!=='gallery'&&layout!=='ford')throw new Error('程序布局类型无效');
  const random=randomFor(context);
  const openings=shuffle([1,2,3,4],random).slice(0,1+random(2));
  const near=bank(true,openings,random),far=bank(false,openings,random);
  const rows=Array.from({length:7},(_,y)=>[...(y===0||y===6?'#########':'#.......#')]);
  for(let y=1;y<=5;y++)rows[y][4]=openings.includes(y)?(layout==='ford'?'~':'.'):'#';
  for(const [x,y] of [...near.walls,...far.walls])rows[y][x]='#';
  // Alternating slots keep a short design on both sides of the divider.
  return {layout,grid:rows.map(row=>row.join('')),deviceSlots:near.slots.flatMap((slot,i)=>[slot,far.slots[i]])};
}

// Reserve explicit coordinates before assigning defaults. A model may
// change one device in a patch, leaving the others on automatic placement.
export function assignSites(plan,devices,outgoingKey){
  const available=[...plan.deviceSlots];
  for(const {at} of devices){
    if(at==null)continue;
    const index=available.findIndex(([x,y])=>Array.isArray(at)&&at.length===2&&x===at[0]&&y===at[1]);
    if(index<0)throw new Error('装置位置已占用或不在可用位置中。Use distinct floorPlan.deviceSlots.');
    available.splice(index,1);
  }
  if(plan.layout==='ford'){
    const goal=devices.find(d=>d.key===outgoingKey);
    const automatic=devices.filter(d=>d.at==null);
    const index=automatic.indexOf(goal);
    const far=available.findIndex(([x])=>x>4);
    if(goal.at!=null?goal.at[0]<4:far<0)
      throw new Error('渡口的交付装置必须在彼岸。Put outgoing.device on the far bank, x > 4.');
    if(index>=0&&available[index][0]<4)
      [available[index],available[far]]=[available[far],available[index]];
  }
  return devices.map(d=>d.at??available.shift());
}
