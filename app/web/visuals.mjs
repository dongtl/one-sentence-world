// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { testConditions,objectVisualActive } from '../game/engine.mjs';
import { ASSET_PALETTE } from '../game/schema.mjs';
import { resolveSceneColor } from './themes.mjs';
import { plateFilm } from '../game/puzzle-plate.mjs';
import { winches } from '../game/puzzle-convoy.mjs';
import { readCars } from '../game/puzzle-yard.mjs';
import { outline } from '../game/puzzle-skyline.mjs';
const contextThemes=new WeakMap();
const ink=(ctx,color)=>resolveSceneColor(color,contextThemes.get(ctx)??'forest');

const cell = 60;
const colors = {
  floor: ['#283e34', '#2c4438'], wall: '#1d3128', ink: '#101d17',
  mint: '#d5f8b5', water: '#91dae1', gold: '#f0c889'
};

function box(ctx, x, y, width, height, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = ink(ctx,fill);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = ink(ctx,stroke);
    ctx.stroke();
  }
}

function circle(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = ink(ctx,fill);
  ctx.fill();
}

function stripe(ctx, x, y, width, height, color) {
  ctx.fillStyle = ink(ctx,color);
  ctx.fillRect(x, y, width, height);
}

function drawRecipe(ctx, recipe, active) {
  for (const [shape, x, y, width, height, color] of active ? recipe.active : recipe.idle) {
    const ink = ASSET_PALETTE[color];
    if (shape === 'rect') {
      stripe(ctx, x, y, width, height, ink);
    } else {
      ctx.beginPath();
      ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = resolveSceneColor(ink,contextThemes.get(ctx)??'forest');
      ctx.fill();
    }
  }
}

function signalTower(ctx,live,caught){
  const light=caught?colors.mint:live?colors.gold:'#71958f';
  if(live){
    for(const dir of [-1,1])for(let i=0;i<3;i++)
      stripe(ctx,30+dir*(14+i*4)-2,15-i*2,4,4+i*4,colors.gold);
  }
  // A stepped silhouette, striped masonry and a lantern on the roof.
  for(let row=0;row<3;row++){
    stripe(ctx,20-row*2,24+row*8,20+row*4,9,colors.ink);
    stripe(ctx,22-row*2,24+row*8,16+row*4,8,row===1?'#d8795b':'#edf0cd');
  }
  box(ctx,16,21,28,5,1,colors.ink);
  box(ctx,21,10,18,12,2,light,colors.ink);
  stripe(ctx,28,11,4,10,colors.ink);
  stripe(ctx,19,8,22,4,colors.ink);
  stripe(ctx,23,5,14,4,'#d8795b');
  box(ctx,26,40,8,10,2,colors.ink);
  box(ctx,12,48,36,5,2,colors.ink);
  if(caught){
    circle(ctx,43,38,10,colors.ink);
    circle(ctx,43,38,8,colors.mint);
    for(const [x,y] of [[38,37],[40,39],[42,41],[44,39],[46,37],[48,35]])stripe(ctx,x-1,y-1,3,3,colors.ink);
  }
}

function ferry(ctx,water,aboard){
  const cargo=water?colors.water:colors.gold;
  // Raise the pennant on the bow, out of the way of the station number.
  if(aboard){
    stripe(ctx,50,7,3,28,colors.ink);
    stripe(ctx,51,7,10,8,colors.mint);
  }
  if(water){
    stripe(ctx,31,5,5,8,cargo);
    stripe(ctx,28,11,11,7,cargo);
    circle(ctx,33.5,22,11,cargo);
    stripe(ctx,27,20,4,6,'#fff6df');
  }else{
    for(const [x,y,w,h] of [[33,4,13,6],[29,10,13,6],[24,16,21,6],[30,22,10,6],[27,28,7,5]])
      stripe(ctx,x,y,w,h,cargo);
  }
  stripe(ctx,6,33,50,7,colors.ink);
  stripe(ctx,10,40,42,7,colors.ink);
  stripe(ctx,16,47,30,4,colors.ink);
  stripe(ctx,10,35,42,4,cargo);
  for(const x of [18,29,40])stripe(ctx,x,42,5,4,'#fff6df');
  for(const x of [5,24,43])stripe(ctx,x,53,13,3,colors.water);
}

function instrument(ctx,room,object,values,cargo){
  const water=cargo.field==='water';
  const ready=object.actions.some(a=>testConditions(a.when,values));
  if(object.id===cargo.express){
    const color=ready?(water?colors.water:colors.gold):'#89a395';
    box(ctx,11,12,42,37,6,colors.ink,color);
    for(const x of [21,33])for(let i=-3;i<=3;i++)stripe(ctx,x+9-3*Math.abs(i),28+i*3,6,4,color);
    stripe(ctx,17,49,30,4,color);
  }else if(object.id===room.objects[4]?.id){
    const brass=ready?colors.gold:'#b98061';
    circle(ctx,32,10,5,brass);
    circle(ctx,32,46,6,colors.gold);
    circle(ctx,32,26,14,brass);
    stripe(ctx,18,26,28,13,brass);
    stripe(ctx,14,38,36,5,brass);
    stripe(ctx,11,42,42,4,colors.ink);
    stripe(ctx,23,20,5,14,'#fff6df');
    if(ready)for(const x of [9,51])stripe(ctx,x,24,4,10,colors.gold);
  }else if(object.id===room.objects[5]?.id){
    if(water){
      for(const [x,y,r] of [[20,26,10],[33,21,13],[45,27,9]])circle(ctx,x,y,r,colors.water);
      stripe(ctx,19,28,28,8,colors.water);
      for(const x of [18,30,42]){
        stripe(ctx,x,40,4,9,colors.water);
        stripe(ctx,x-2,46,8,5,colors.water);
      }
    }else{
      // A narrow incoming beam splits into three rays at the prism.
      stripe(ctx,4,32,20,4,'#fff6df');
      for(let i=0;i<5;i++)for(const [slope,color] of [[-1,colors.water],[0,colors.gold],[1,'#db8168']])
        stripe(ctx,36+4*i,32+slope*(4+2*i),4,4,color);
      for(let i=0;i<9;i++)stripe(ctx,30-2*i,10+4*i,4+4*i,4,colors.ink);
      for(let i=0;i<6;i++)stripe(ctx,30-2*i,18+4*i,4+4*i,4,colors.gold);
      stripe(ctx,27,29,5,9,'#fff6df');
    }
  }else return false;
  return true;
}

// A round tip for celadon and a broad flat brush for gold. Keep the
// silhouette legible under a device number in every palette.
function glazeBrush(ctx,blue){
  const dye=blue?colors.water:colors.gold;
  box(ctx,12,32,36,20,5,colors.ink);
  stripe(ctx,15,35,30,12,dye);
  stripe(ctx,12,31,36,5,'#db8168');
  stripe(ctx,30,5,7,17,'#db8168');
  stripe(ctx,28,17,11,7,'#fff6df');
  if(blue){
    circle(ctx,33,27,6,colors.water);
    stripe(ctx,31,29,4,7,colors.water);
    circle(ctx,24,24,3,colors.water);
  }else{
    stripe(ctx,25,23,17,10,dye);
    stripe(ctx,28,26,2,6,colors.ink);
    stripe(ctx,35,25,2,7,colors.ink);
  }
  stripe(ctx,18,38,8,3,'#fff6df');
}

// A wing with a drop or lightning bolt, rising air and a strapped crate.
// Keep their outlines different even when palette contrast is limited.
function flightStation(ctx,slot,values,sky){
  const {ink:edge,water,gold,mint}=colors,white='#fff6df';
  if(slot===5){
    const paint=values[sky.boost]?mint:water;
    for(const x of [10,26,42]){
      const top=x===26?5:16;
      for(let dy=0;dy<4;dy++)stripe(ctx,x+4-dy*2,top+dy*4,4+dy*4,4,paint);
      stripe(ctx,x+3,top+14,6,30-top,paint);
    }
    stripe(ctx,9,48,43,4,edge);stripe(ctx,16,48,29,3,white);
  }else if(slot===6){
    box(ctx,11,14,42,38,4,edge);
    stripe(ctx,14,17,36,31,values[sky.caught]?mint:'#db8168');
    stripe(ctx,29,17,7,31,gold);
    stripe(ctx,14,28,36,6,gold);
    stripe(ctx,16,19,9,5,white);
    if(values[sky.caught]){
      for(let i=0;i<3;i++)stripe(ctx,19+i*4,31+i*4,6,6,edge);
      for(let i=0;i<5;i++)stripe(ctx,27+i*4,39-i*4,6,6,edge);
    }
  }else{
    const wet=slot===3,paint=wet?water:gold;
    for(let i=0;i<4;i++){
      stripe(ctx,4+4*i,22+i*6,52-i*8,5,paint);
    }
    circle(ctx,31,30,14,edge);
    if(wet){
      circle(ctx,31,33,8,paint);
      for(let i=0;i<4;i++)stripe(ctx,30-2*i,19+3*i,3+4*i,3,paint);
      stripe(ctx,26,31,3,5,white);
    }else{
      for(let i=0;i<3;i++){
        stripe(ctx,32-4*i,19+4*i,8,5,paint);
        stripe(ctx,31-3*i,31+4*i,7,4,paint);
      }
      stripe(ctx,22,28,18,5,paint);
    }
    stripe(ctx,19,48,24,4,values[wet?'water':'power']===3?mint:edge);
  }
}

function lampSwitch(ctx,letters,values,plate){
  const lit=letters.split('').map(c=>values[plate.lamps['ABCD'.indexOf(c)]]);
  const single=letters.length===1;
  const armed=values[plate.phase]>=2;
  ctx.translate(0,9);
  box(ctx,3,13,54,34,8,colors.ink,'#779fa8');
  stripe(ctx,12,47,36,5,'#779fa8');
  if(single&&!armed){
    const water=plateFilm(plate,values)==='water';
    stripe(ctx,12,23,15,15,water?colors.water:'#537987');
    stripe(ctx,31,23,15,15,water?'#76624d':colors.gold);
    stripe(ctx,water?12:31,18,15,3,'#f4f4e5');
    return;
  }
  for(const [i,c] of [...letters].entries()){
    const x=single?30:18+24*i;
    circle(ctx,x,30,11,lit[i]?'#ffe29a':'#425564');
    ctx.fillStyle=lit[i]?'#172b37':'#ffffff';
    ctx.font='bold 17px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(c,x,31);
  }
}

export function paintDevice(ctx, room, object, values, theme, boats, cargo, kiln, bells, sky, plate) {
  if(theme!==undefined)contextThemes.set(ctx,theme);
  const bound = object.stateField ? values[object.stateField] : undefined;
  const recipe = room.assets?.[object.kind];
  if (recipe) {
    drawRecipe(ctx, recipe, objectVisualActive(object,values));
    return;
  }
  if(plate){
    const control=plate.controls[room.objects.indexOf(object)-3];
    if(control)return lampSwitch(ctx,control,values,plate);
  }
  if(sky){
    const slot=room.objects.indexOf(object);
    if(slot>=3&&slot<=6)return flightStation(ctx,slot,values,sky);
  }
  if(bells&&(object===room.objects[3]||object===room.objects[4])){
    const blue=object===room.objects[3],paint=blue?colors.water:colors.gold;
    const recorded=values[blue?bells.blue:bells.gold];
    stripe(ctx,28,5,7,7,colors.ink);
    circle(ctx,31,27,17,colors.ink);
    circle(ctx,31,27,14,paint);
    stripe(ctx,14,26,34,14,colors.ink);
    stripe(ctx,17,26,28,14,paint);
    circle(ctx,31,47,6,colors.ink);
    circle(ctx,31,47,4,paint);
    stripe(ctx,10,39,42,7,colors.ink);
    stripe(ctx,13,39,36,4,paint);
    stripe(ctx,21,21,4,12,'#fff6df');
    if(!blue)stripe(ctx,30,18,8,17,colors.ink);
    if(recorded){
      stripe(ctx,5,24,5,11,paint);
      stripe(ctx,52,24,5,11,paint);
      stripe(ctx,19,33,24,4,'#fff6df');
    }
    return;
  }
  if(kiln&&(object===room.objects[3]||object===room.objects[4])){
    glazeBrush(ctx,object===room.objects[3]);
    return;
  }
  if(cargo&&instrument(ctx,room,object,values,cargo))return;
  if(boats&&(object.id===boats.water||object.id===boats.power)){
    const water=object.id===boats.water;
    ferry(ctx,water,values[room.water[0][0]]===(water?1:2));
    return;
  }
  // Recognize the timed sender and receiver by its rules, independent of
  // language. Older saves can still use any existing custom kind name.
  if(object.kind==='relay'){
    const signal=room.timers?.find(id=>object.actions?.some(a=>a.set[id]>0)&&
      object.actions.some(a=>a.when.some(([key,op,t])=>key===id&&op==='='&&t>0)));
    if(signal){signalTower(ctx,values[signal]>0,bound===1);return;}
  }
  const projected = bound === undefined ? values : {...values, bloom: bound, route: bound, water:bound*3,power:bound*3,deviceState:bound};
  device(ctx, object, projected);
}

function device(ctx, object, values) {
  const energized = values.power > 0;
  switch (object.kind) {
    case 'tank':
    case 'source': {
      const amount = object.kind === 'source' && values.deviceState === undefined ? 3 : values.water;
      box(ctx, 12, 8, 36, 42, 7, '#508982', '#a1c9aa');
      box(ctx, 16, 15, 28, 29, 5, '#1e4947');
      if (amount > 0) {
        box(ctx, 17, 43 - amount * 8, 26, amount * 8, 3, colors.water);
        stripe(ctx, 19, 44 - amount * 8, 22, 1, '#bbebed');
      }
      box(ctx, 28, 5, 4, 11, 2, colors.water);
      stripe(ctx, 14, 45, 32, 2, '#a1c9aa');
      for (let i = 0; i < 3; i++) stripe(ctx, 36, 20 + i * 6, 5, 1, '#a3c8be');
      break;
    }
    case 'battery':
      box(ctx, 9, 15, 40, 28, 5, '#81634b', '#e0b780');
      box(ctx, 48, 22, 6, 14, 2, '#cf9c6c');
      for (let i = 0; i < 3; i++) {
        box(ctx, 14 + i * 11, 20, 8, 18, 2, i < values.power ? colors.gold : '#45392d');
      }
      break;
    case 'crank':
      // A spoked wheel and offset hand grip remain distinct from battery
      // cells even when the board is scaled to small touch targets.
      box(ctx,10,42,40,8,3,'#89a395',colors.ink);
      circle(ctx,29,28,19,colors.ink);
      circle(ctx,29,28,16,colors.gold);
      circle(ctx,29,28,12,'#1e3230');
      stripe(ctx,27,15,4,26,colors.gold);
      stripe(ctx,16,26,26,4,colors.gold);
      circle(ctx,29,28,6,'#89a395');
      circle(ctx,29,28,3,colors.ink);
      box(ctx,36,13,16,7,3,colors.water,colors.ink);
      circle(ctx,50,16,5,colors.water);
      break;
    case 'pump':
    case 'frost': {
      const cold = object.kind === 'frost';
      box(ctx, 8, 32, 44, 15, 5, cold ? '#37616a' : '#367971', '#a8d1b9');
      box(ctx, 45, 34, 11, 10, 2, cold ? '#78a4ae' : colors.water);
      circle(ctx, 28, 28, 16, cold ? '#8ac8d3' : '#81ba9b');
      circle(ctx, 28, 28, 6, '#2f6050');
      if (!cold) {
        ctx.beginPath();
        ctx.arc(28, 28, 11, Math.PI, Math.PI * 1.72);
        ctx.strokeStyle = ink(ctx,'#c2e3a7');
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      circle(ctx, 40, 16, 3, energized ? colors.mint : '#526d64');
      if (cold) {
        stripe(ctx, 27, 20, 2, 15, '#d2f6ee');
        stripe(ctx, 21, 26, 14, 2, '#d2f6ee');
      }
      break;
    }
    case 'lamp':
      if (values.bloom) circle(ctx, 30, 29, 27, '#efd8993d');
      box(ctx, 27, 21, 6, 24, 2, '#a99460');
      ctx.beginPath();
      ctx.moveTo(19, 12);
      ctx.lineTo(40, 12);
      ctx.lineTo(49, 27);
      ctx.lineTo(10, 27);
      ctx.closePath();
      ctx.fillStyle = ink(ctx,values.bloom ? '#ffe1a2' : '#b49c62');
      ctx.fill();
      box(ctx, 12, 25, 35, 4, 2, values.bloom ? '#fff2be' : '#dfca8c');
      box(ctx, 17, 43, 26, 5, 2, '#9c8856');
      break;
    case 'plant':
      box(ctx, 28, 17, 4, 19, 2, '#93bf85');
      circle(ctx, 24, 21, 7, '#86c28b');
      circle(ctx, 35, 17, 8, '#abda95');
      if (values.bloom) {
        for (let i = 0; i < 5; i++) {
          const angle = (Math.PI * 2 * i) / 5;
          circle(ctx, 30 + Math.cos(angle) * 6, 13 + Math.sin(angle) * 6, 5, '#e9a88d');
        }
        circle(ctx, 30, 13, 4, '#f4da9a');
      }
      box(ctx, 18, 32, 24, 17, 4, '#af795f');
      box(ctx, 16, 31, 28, 5, 2, '#e6ae86');
      break;
    case 'switch': {
      const reversed=values.route===1,dx=reversed?-1:1;
      box(ctx,9,33,42,16,5,'#89a395',colors.ink);
      box(ctx,14,37,32,7,3,'#1e3230');
      for(let i=0;i<=6;i++)circle(ctx,30+dx*i*2,40-i*4,3,'#89a395');
      circle(ctx,30+dx*12,16,9,colors.ink);
      circle(ctx,30+dx*12,16,7,reversed?colors.gold:colors.water);
      stripe(ctx,27+dx*12,12,5,2,'#edf0cd');
      circle(ctx,30,40,4,colors.mint);
      break;
    }
    case 'valve':
      box(ctx, 9, 25, 42, 12, 4, '#65736b');
      box(ctx, 24, 13, 12, 31, 4, '#698d76');
      circle(ctx, 30, 21, 11, '#2a4d42');
      circle(ctx, 30, 21, 8, '#a3c6a0');
      stripe(ctx, values.route === 1 ? 23 : 29, values.route === 1 ? 20 : 14,
        values.route === 1 ? 14 : 2, values.route === 1 ? 2 : 14, '#476759');
      break;
    case 'lock': {
      const open = (values.deviceState ?? values.released ?? values.gate ?? 0) === 1;
      ctx.beginPath();ctx.arc(open ? 39 : 30,19,12,Math.PI,open ? Math.PI*1.85:Math.PI*2);
      ctx.strokeStyle=ink(ctx,open?colors.mint:'#a8b6a4');ctx.lineWidth=5;ctx.stroke();ctx.lineWidth=1;
      box(ctx,14,23,32,26,5,open?'#597e55':'#78674b',open?colors.mint:colors.gold);
      circle(ctx,30,34,4,colors.ink);stripe(ctx,29,36,2,6,colors.ink);
      break;
    }
    default:
      box(ctx, 12, 12, 36, 35, 6, '#426357', '#739187');
      box(ctx, 18, 19, 24, 10, 3, '#1c372e');
      circle(ctx, 22, 37, 3, energized ? colors.mint : '#64756d');
      circle(ctx, 32, 37, 3, colors.gold);
  }
}

function drawWater(ctx, open, countdown, bridge) {
  const frozen = open && !bridge;
  box(ctx, 1, 1, 58, 58, 4, frozen ? '#57939d' : '#254755');
  for (const row of [13, 29, 45]) {
    stripe(ctx, 7 + (row % 5), row, 39 - row % 7, 1, frozen ? '#aaddde' : '#447582');
  }
  if (open && bridge) {
    box(ctx, 3, 9, 54, 42, 5, '#846147', '#edc58f');
    for (const row of [13, 23, 33, 43]) stripe(ctx, 5, row, 50, 2, '#b48862');
    stripe(ctx, 4, 9, 52, 3, '#e5bc93');
    stripe(ctx, 4, 47, 52, 3, '#e5bc93');
  }
  if (frozen) {
    stripe(ctx, 35, 18, 1, 25, '#82bdc5');
    stripe(ctx, 17, 33, 26, 1, '#98cfd3');
  }
  if (open && countdown != null) {
    ctx.font = '700 12px monospace';
    if (bridge) box(ctx, 6, 34, 19, 15, 3, '#403627');
    ctx.fillStyle = ink(ctx,'#f8fff0');
    ctx.fillText(String(countdown), 10, bridge ? 46 : 52);
  }
}

function paintRoute(ctx,state,{tiles,blocked},convoy) {
  const color=blocked?colors.gold:colors.mint;
  const center=(x,y)=>convoy&&x===4?[x*cell+12,y*cell+43]:[(x+.5)*cell,(y+.5)*cell];
  ctx.save();
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(...center(state.x,state.y));
  for(const [x,y] of tiles)ctx.lineTo(...center(x,y));
  ctx.strokeStyle=ink(ctx,color);
  ctx.lineWidth=3;
  ctx.setLineDash([3,9]);
  ctx.stroke();
  ctx.setLineDash([]);
  for(const [x,y] of tiles){
    const [cx,cy]=center(x,y);
    circle(ctx,cx,cy,6,colors.ink);
    circle(ctx,cx,cy,4,color);
  }
  const [x,y]=tiles.at(-1);
  ctx.translate(...center(x,y));
  if(convoy&&x===4)ctx.scale(.72,.72);
  ctx.rotate(Math.PI/4);
  box(ctx,-10,-10,20,20,3,colors.ink,color);
  if(blocked){
    ctx.rotate(-Math.PI/4);
    stripe(ctx,-1.5,-7,3,9,color);
    circle(ctx,0,6,1.8,color);
  }else box(ctx,-4,-4,8,8,1,color);
  ctx.restore();
}

// Use the very same projected path as the face prompt. The dark bezel
// separates a lit ray from both pale tiles and the dotted walk preview.
function paintRay(ctx,beam){
  if(!beam.open)return;
  ctx.save();
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();
  for(const [i,[x,y]] of beam.path.entries()){
    if(i)ctx.lineTo(x*cell+30,y*cell+24);
    else ctx.moveTo(x*cell+30,y*cell+24);
  }
  const glow=beam.aligned?'#ffcd68':'#8ce8ee';
  ctx.shadowColor=glow;ctx.shadowBlur=9;
  ctx.lineWidth=7;ctx.strokeStyle='#18313c';ctx.stroke();
  ctx.shadowBlur=0;ctx.lineWidth=4;ctx.strokeStyle=glow;ctx.stroke();
  ctx.lineWidth=1.5;ctx.strokeStyle='#fffceb';ctx.stroke();
  const end=beam.path.at(-1);
  if(!beam.aligned){
    const x=end[0]*cell+30,y=end[1]*cell+24;
    circle(ctx,x,y,7,'#18313c');circle(ctx,x,y,4,glow);
  }
  ctx.restore();
}

function paintMirror(ctx,slot,beam){
  const selector=slot===3,upper=slot===4;
  const active=beam.open&&(selector||upper===!beam.arm);
  const direction=selector?beam.arm:upper?(beam.angle?1:3):(beam.angle?2:0);
  const tint=active?'#ffe095':'#b4e2ea';
  ctx.save();
  ctx.translate(30,24);
  circle(ctx,0,0,19,colors.ink);
  circle(ctx,0,0,17,active?'#e8ac48':'#779fa8');
  circle(ctx,0,0,14,'#233946');
  if(!selector){
    ctx.save();
    ctx.rotate((upper===Boolean(beam.angle)?1:-1)*Math.PI/4);
    box(ctx,-13,-3,26,6,2,'#64849f');
    stripe(ctx,-12,-3,24,2,'#efffff');
    ctx.restore();
  }
  ctx.rotate(direction*Math.PI/2);
  ctx.beginPath();
  if(selector){
    ctx.moveTo(-10,-3);ctx.lineTo(3,-3);ctx.lineTo(3,-9);ctx.lineTo(12,0);
    ctx.lineTo(3,9);ctx.lineTo(3,3);ctx.lineTo(-10,3);
  }else{
    ctx.moveTo(11,-7);ctx.lineTo(22,0);ctx.lineTo(11,7);
  }
  ctx.closePath();ctx.fillStyle=tint;ctx.fill();
  ctx.restore();
}

function paintFaces(ctx,beam){
  for(const [side,x,y] of [['top',30,6],['left',9,24]]){
    const stored=beam.charged||beam.first===side;
    const ready=beam.aligned&&beam.face===side;
    circle(ctx,x,y,6,'#18313c');
    if(stored)circle(ctx,x,y,4,'#ffe095');
    else if(ready)circle(ctx,x,y,3,'#8ce8ee');
  }
}

// The lock occupies the five real water tiles. Cargo differs by silhouette
// and hue. The letters stay at their berths while the boats trade places.
function drawBerth(ctx,row,load,selected,occupied){
  const water=load===2;
  const hull=water?'#6ed5eb':'#ffc771';
  const dark='#132e40',rim=selected?'#fff7d6':'#315c6c';
  box(ctx,0,0,60,60,0,'#194353');
  for(const y of [6,23,45,54]){
    stripe(ctx,5+(y*7+row*3)%19,y,11,1,'#397285');
    stripe(ctx,32+(y+row*6)%12,y+2,12,1,'#418198');
  }
  for(const x of [0,56]){
    stripe(ctx,x,0,4,60,rim);
    stripe(ctx,x,10,4,5,'#91b5b1');
  }
  if(load){
    // Narrow prow, deck rail and two wakes.
    ctx.save();
    if(occupied)ctx.translate(5,0);
    stripe(ctx,26,51,2,6,'#9ababf');stripe(ctx,45,51,2,5,'#9ababf');
    ctx.fillStyle=dark;ctx.strokeStyle=selected?'#fff7d6':hull;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(36,4);ctx.lineTo(52,14);ctx.lineTo(51,48);
    ctx.lineTo(46,52);ctx.lineTo(26,52);ctx.lineTo(21,48);ctx.lineTo(20,14);ctx.closePath();ctx.fill();ctx.stroke();
    box(ctx,24,15,24,27,5,hull);
    ctx.fillStyle=dark;
    ctx.beginPath();
    if(water){
      ctx.moveTo(36,18);ctx.bezierCurveTo(32,25,23,34,36,39);
      ctx.bezierCurveTo(49,34,40,25,36,18);
    }else{
      ctx.moveTo(36,18);ctx.lineTo(28,30);ctx.lineTo(35,30);ctx.lineTo(32,40);
      ctx.lineTo(44,26);ctx.lineTo(37,26);ctx.lineTo(41,18);
    }
    ctx.closePath();ctx.fill();
    stripe(ctx,29,45,14,3,hull);
    ctx.restore();
  }
  const top=occupied?2:19;
  box(ctx,1,top,18,23,4,selected?'#fff7d6':dark);
  ctx.font='bold 18px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=selected?dark:'#ffffff';ctx.fillText('ABCDE'[row],10,top+12);
}

function drawWinch(ctx,letters,ready){
  const rope=ready?colors.gold:'#819399';
  box(ctx,8,14,46,38,7,'#122d3c','#70959c');
  for(const x of [12,41])stripe(ctx,x,8,8,19,rope);
  for(let y=11;y<=24;y+=4)stripe(ctx,20,y,21,2,rope);
  ctx.fillStyle=ready?'#fff4ce':'#bfcbcf';ctx.font='bold 22px sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(letters,31,40);
}

// The badge occupies the upper left. Leave the copper windings below
// it. Their number is the printed weight. A second lit row means doubled.
function drawCoil(ctx,weight,marks){
  const frame='#162636',copper=marks?colors.gold:'#b8825c';
  box(ctx,5,18,50,33,6,frame,'#637c8a');
  stripe(ctx,8,29,44,7,'#97b1c3');
  for(let i=0;i<weight;i++){
    const left=26+(i-(weight-1)/2)*12;
    box(ctx,left,20,8,25,3,copper);
    stripe(ctx,left+1,23,6,4,marks?'#ffecab':'#edb584');
    stripe(ctx,left,39,8,3,'#87492c');
  }
  for(let row=0;row<2;row++){
    const lit=marks>row*weight;
    box(ctx,31,10-row*7,21,6,2,lit?colors.water:frame,frame);
  }
  if(marks)stripe(ctx,11,48,39,4,colors.water);
}

// The cars are blue and amber on all three palettes. The arrows show
// their individual next directions. A bar means the car is at its stop.
// The sky advances only on a game turn. The first shutter spends one
// tick, so the second arc starts at first.beat - 1, above the first lens.
// The upper wall stays outside the walkable grid. A tanker has a round
// drum and a charging car has a square battery, in every palette.
// Draw the committed head on the top wall. The separate program panel
// shows the rehearsal, so editing never moves this physical indicator.
function drawPlotter(ctx,chart,v){
  const {mint,gold,water,ink:dark}=colors,f=chart.fields;
  const powered=v[f.online],sent=v[f.welded];
  ctx.save();
  box(ctx,8,2,524,56,5,dark,'#516e6b');
  for(const [x,sign,color] of [[26,1,water],[514,-1,gold]]){
    for(let i=0;i<3;i++){
      const px=x+sign*i*34,y=14+16*i;
      circle(ctx,px,y,5,color);circle(ctx,px,y,2,dark);
      stripe(ctx,px,y-1,sign*(175-i*34),2,color);
      stripe(ctx,x+sign*175,y-1,2,8-i*6,color);
      stripe(ctx,x+sign*175,y+6-i*6,sign*26,2,color);
    }
  }
  for(let i=0;i<9;i++){
    const col=i%3,row=Math.floor(i/3),kk='abc'[col]+(row+1);
    const x=234+col*36,y=12+row*18;
    const pad=chart.water.startsWith(kk)?water:chart.power.startsWith(kk)?gold:null;
    box(ctx,x-15,y-7,30,14,3,pad??'#31463d',pad??'#516e6b');
    if(v[f.col]===col&&v[f.row]===row){
      ctx.save();ctx.translate(x,y);ctx.rotate(v[f.facing]*Math.PI/2);
      const edge=pad?dark:powered?mint:'#8eaa99';
      stripe(ctx,-1,-5,3,11,edge);
      for(let n=0;n<5;n++)stripe(ctx,-n,-6+n,2*n+1,1,edge);
      ctx.restore();
    }
  }
  if(chart.limit)for(let n=0;n<chart.limit;n++)
    stripe(ctx,320+n*10,39,7,9,n<v[f.clock]||sent?mint:'#516e6b');
  ctx.restore();
}

function drawPlotterKey(ctx,slot,active){
  const {mint,gold,water,ink:dark}=colors;
  const light=active?mint:'#8eaa99';
  box(ctx,8,6,44,42,7,dark,light);
  stripe(ctx,14,42,32,3,light);
  if(slot===6){
    for(const x of [19,39])stripe(ctx,x,15,6,20,gold);
    stripe(ctx,21,23,20,5,light);circle(ctx,32,25,7,water);
  }else{
    ctx.save();ctx.translate(31,23);ctx.rotate((slot-4)*Math.PI/2);
    stripe(ctx,-2,-8,5,21,light);
    for(let n=0;n<8;n++)stripe(ctx,-n,-12+n,2*n+2,2,light);
    if(slot!==4)stripe(ctx,slot===3?0:-10,9,12,4,light);
    ctx.restore();
  }
}

// The boat sits inside the unused top wall. The tide marks show the
// remaining turns, and the two holds reflect the actual pickup order.
function drawFreight(ctx,chart,v){
  const {ink:night,water,gold,mint}=colors,f=chart.fields;
  const left=v[f.clock],done=v[f.sent],open=v[f.line];
  ctx.save();
  box(ctx,8,2,524,56,6,night,'#516e6b');
  circle(ctx,470,21,13,gold);
  for(let i=0;i<chart.turns;i++){
    const x=24+i*23;
    const h=6+i*2;
    box(ctx,x,39-h,17,h,2,done?mint:i<left?water:'#516e6b');
  }
  // Harbor lights and waves.
  for(let i=0;i<3;i++){
    stripe(ctx,306+i*11,32-i*6,3,11+i*6,mint);
    stripe(ctx,306+i*11,32-i*6,7,3,gold);
  }
  for(let i=0;i<17;i++){
    stripe(ctx,16+i*30,46,23,2,water);
    stripe(ctx,27+i*30,51,15,2,'#516e6b');
  }
  const x=done?390:open?344:318;
  box(ctx,x+5,14,25,21,3,mint);
  stripe(ctx,x+9,18,16,7,night);
  stripe(ctx,x+14,8,6,7,gold);
  for(const [i,k] of [f.first,f.second].entries()){
    const w=v[k]?Number(chart.weights[v[k]-1]):0,b=x+34+i*29;
    box(ctx,b,11,25,23,2,w?gold:night,'#516e6b');
    for(let j=0;j<w;j++)stripe(ctx,b+4+(j%3)*7,16+Math.floor(j/3)*8,4,5,night);
  }
  box(ctx,x,33,107,11,5,done?mint:water);
  stripe(ctx,x+5,34,92,3,night);
  ctx.restore();
}

function drawFreightCrate(ctx,weight,taken){
  const {ink:night,gold,mint}=colors;
  const edge=taken?mint:gold;
  box(ctx,9,8,44,39,4,taken?night:gold,edge);
  stripe(ctx,12,14,38,3,taken?edge:night);
  if(taken){
    stripe(ctx,20,28,5,6,mint);stripe(ctx,25,33,6,5,mint);
    stripe(ctx,31,27,5,6,mint);stripe(ctx,36,22,5,5,mint);
  }else for(let i=0;i<weight;i++)stripe(ctx,17+(i%3)*11,21+Math.floor(i/3)*11,7,7,night);
}

function drawSkyline(ctx,chart,v){
  const {ink:night,gold,water,mint}=colors;
  const a=v[chart.fields.a],b=v[chart.fields.b],lit=v[chart.fields.lit];
  const shadow=outline(chart,a,b);
  const matched=shadow===chart.water?water:shadow===chart.power?gold:null;
  ctx.save();
  box(ctx,8,2,524,56,6,night,matched??'#516e6b');
  circle(ctx,478,20,12,lit?gold:'#516e6b');
  circle(ctx,483,17,11,night);
  for(const [x,y] of [[42,15],[73,26],[188,8],[243,21],[415,11],[449,26],[510,37]]){
    stripe(ctx,x,y-2,1,5,mint);stripe(ctx,x-2,y,5,1,mint);
  }
  for(let i=0;i<6;i++){
    const x=81+i*64,h=Number(shadow[i]);
    stripe(ctx,x,52,58,2,matched??'#516e6b');
    if(!h)continue;
    const top=51-h*14,edge=matched??(Number(chart.a[i-a])===h?water:gold);
    box(ctx,x+3,top,52,h*14,2,'#31463d',lit?edge:'#516e6b');
    stripe(ctx,x+15,top-3,28,3,lit?edge:'#516e6b');
    for(let y=0;y<h;y++)for(let u=0;u<5;u++)
      stripe(ctx,x+7+u*10,top+4+y*14,5,6,lit&&(u+i+y)%4?edge:night);
  }
  ctx.restore();
}

function drawYard(ctx,chart,v){
  const {ink:dark,mint,gold,water}=colors,rail='#819399',steel='#31463d';
  ctx.save();
  for(let x=7;x<540;x+=16)stripe(ctx,x,46,7,11,steel);
  stripe(ctx,0,47,540,3,rail);stripe(ctx,0,54,540,2,rail);
  if(v[chart.fields.sent]){ctx.restore();return}
  const wheels=x=>{
    for(const dx of [-23,23]){
      circle(ctx,x+dx,42,7,dark);circle(ctx,x+dx,42,4,rail);circle(ctx,x+dx,42,1.6,dark);
    }
    box(ctx,x-36,33,72,6,2,dark,rail);
  };
  stripe(ctx,100,35,366,4,dark);
  const cars=readCars(v,chart.fields);
  for(let i=0;i<4;i++){
    const x=138+88*i;
    wheels(x);
    if(cars[i]==='W'){
      box(ctx,x-11,4,22,8,2,steel,water);
      box(ctx,x-34,9,68,24,11,water,dark);
      for(const dx of [-20,16])stripe(ctx,x+dx,10,4,22,steel);
      stripe(ctx,x-11,14,22,3,'#f0f3fa');
      stripe(ctx,x-11,26,22,3,steel);
    }else{
      box(ctx,x-32,10,64,23,3,gold,dark);
      for(const dx of [-23,12])stripe(ctx,x+dx,5,11,5,rail);
      stripe(ctx,x-23,19,12,4,dark);
      stripe(ctx,x+10,19,13,4,dark);stripe(ctx,x+15,15,4,12,dark);
    }
  }
  wheels(487);
  box(ctx,451,19,70,15,4,steel,mint);
  box(ctx,453,6,32,27,3,steel,mint);
  stripe(ctx,459,10,19,12,water);stripe(ctx,468,10,3,12,steel);
  stripe(ctx,499,9,11,10,rail);stripe(ctx,495,6,19,5,steel);
  circle(ctx,519,24,4,gold);
  ctx.restore();
}

function drawComet(ctx,room,chart,v){
  const f=chart.fields,count=v[f.clock],track=v[f.track],shots=v[f.shots];
  const route=track===1?chart.water:chart.power;
  const center=shot=>(room.objects[shot.station-1].at[0]+.5)*cell;
  const tone=track===2?colors.gold:colors.water;
  ctx.save();
  for(let k=0;k<21;k++){
    ctx.globalAlpha=.25+(k%4)*.12;
    const x=99+(k*49)%302,y=68+((k*41)%42);
    stripe(ctx,x,y,k%3?2:4,2,colors.mint);
  }
  if(track&&shots<2&&count>=route[shots].beat){
    const to=center(route[shots]),from=shots?center(route[0]):4.5*cell;
    const start=shots?route[0].beat-1:12,end=route[shots].beat;
    const progress=(start-count)/(start-end),x=from+(to-from)*progress;
    const y=96-14*Math.sin(progress*Math.PI),direction=Math.sign(to-from);
    for(let i=1;i<=7;i++){
      ctx.globalAlpha=.28;
      circle(ctx,from+(to-from)*i/8,96-14*Math.sin(Math.PI*i/8),1.6,tone);
    }
    ctx.globalAlpha=.18;
    circle(ctx,x,y,17,tone);
    if(count===end){
      stripe(ctx,x-3,y+8,6,36,tone);
      ctx.globalAlpha=.85;
      stripe(ctx,x-1,y+8,2,33,tone);
    }
    for(let i=8;i>0;i--){
      ctx.globalAlpha=1-i/10;
      stripe(ctx,x-direction*5*i-3,y-2*i-3,6,Math.max(2,9-i),tone);
      if(i%2===0)stripe(ctx,x-direction*4*i,y-3*i-4,3,3,colors.gold);
    }
    ctx.globalAlpha=1;
    circle(ctx,x,y,9,colors.ink);circle(ctx,x,y,7,tone);
    stripe(ctx,x-12,y-1.5,24,3,colors.mint);
    stripe(ctx,x-1.5,y-12,3,24,colors.mint);
  }
  ctx.restore();
}

function drawObservatory(ctx,slot,f,v,ready){
  const tint=v[f.track]===2?colors.gold:colors.water;
  if(slot===2){
    stripe(ctx,7,30,15,5,colors.mint);
    box(ctx,19,19,21,26,6,colors.ink,colors.mint);
    for(const sign of [1,-1])for(let j=0;j<4;j++)
      stripe(ctx,38+j*4,31+sign*(5+3*j),6,4,sign>0?colors.gold:colors.water);
    circle(ctx,30,32,6,ready?colors.mint:colors.water);
  }else if(slot===3){
    box(ctx,8,13,44,40,9,colors.ink,tint);
    const r=v[f.clock]*Math.PI/6;
    circle(ctx,30,30,14,tint);
    for(let i=0;i<=10;i++)circle(ctx,30+Math.sin(r)*i,30-Math.cos(r)*i,1.8,colors.ink);
    for(let i=0;i<2;i++)stripe(ctx,18+i*14,47,10,3,v[f.shots]>i?colors.mint:'#597367');
  }else{
    for(let j=0;j<5;j++){
      stripe(ctx,28-j*3,32+j*4,6,5,colors.ink);
      stripe(ctx,28+j*3,32+j*4,6,5,colors.ink);
    }
    ctx.save();ctx.translate(30,27);ctx.rotate((slot-5)*.52);
    box(ctx,-7,-11,14,24,3,tint,colors.ink);
    box(ctx,-11,-15,22,8,2,ready?colors.mint:colors.gold,colors.ink);
    circle(ctx,0,9,5,colors.ink);ctx.restore();
    if(ready){
      stripe(ctx,42,10,16,4,colors.mint);stripe(ctx,48,4,4,16,colors.mint);
    }
  }
}

function drawLift(ctx,slot,{fields:f,spec},v,ready){
  const inkColor=colors.ink;
  if(slot===2){
    stripe(ctx,9,8,48,5,inkColor);
    for(const [x,k,tint] of [[12,f.a,colors.water],[36,f.b,colors.gold]]){
      const y=38-v[k]*9;
      stripe(ctx,x+9,7,3,45,inkColor);
      if(spec.gate&&f[spec.gate[0].toLowerCase()]===k){
        const dock=Number(spec.gate[1]);
        const signal=v[k]===dock?colors.mint:tint;
        stripe(ctx,x-6,45-dock*9,30,4,signal);
        circle(ctx,x-5,47-dock*9,3,signal);
      }
      box(ctx,x,y,19,18,3,tint,inkColor);
      stripe(ctx,x+4,y+4,11,6,'#fff2cd');
    }
    stripe(ctx,9,54,48,3,inkColor);
  }else if(slot===3){
    const reverse=v[f.reverse];
    box(ctx,10,15,46,33,8,inkColor);
    if(spec.gate)stripe(ctx,17,8,32,5,ready?colors.mint:colors.gold);
    for(const i of [0,1]){
      const x=23+i*20;
      stripe(ctx,x-3,18,6,27,'#85a1af');
      circle(ctx,x,i&&reverse?39:24,7,i?colors.gold:colors.water);
    }
  }else if(slot===4||slot===5){
    const step=slot===4?1:-1;
    for(const [x,k,d,tint] of [[21,f.a,step,colors.water],[46,f.b,v[f.reverse]?-step:step,colors.gold]]){
      if(v[k]===(d===1?3:0)){
        box(ctx,x-10,27,20,9,2,tint,inkColor);
        continue;
      }
      stripe(ctx,x-4,20,9,28,tint);
      for(let i=0;i<4;i++)stripe(ctx,x-3-i*3,d===1?9+i*4:49-i*4,7+i*6,5,tint);
    }
  }else{
    box(ctx,13,14,41,36,4,ready?colors.mint:'#c88f56',inkColor);
    stripe(ctx,29,14,10,16,'#ffe5ae');
    stripe(ctx,19,39,15,5,inkColor);
    stripe(ctx,9,52,49,4,inkColor);
  }
}

function drawTram(ctx,powered){
  const navy='#172733',paint=powered?colors.gold:'#95aab3';
  stripe(ctx,12,54,38,4,navy);
  for(const x of [17,43])circle(ctx,x,50,6,navy);
  box(ctx,10,12,40,38,6,paint,navy);
  box(ctx,14,18,32,17,3,navy);
  stripe(ctx,28,18,4,17,paint);
  stripe(ctx,24,7,20,5,navy);
  for(const x of [18,42])circle(ctx,x,42,4,powered?'#ffffda':navy);
}

// The cargo controls keep their station numbers when a load changes
// platforms. A small foot marker follows the load under its icon.
function drawMagnetLoad(ctx,slot,onRight){
  const tone=slot===3?colors.water:slot===4?colors.mint:colors.gold;
  if(slot===3){
    circle(ctx,32,28,22,tone);
    circle(ctx,32,28,16,colors.ink);
    stripe(ctx,29,11,6,34,tone);
    stripe(ctx,15,25,34,6,tone);
    circle(ctx,32,28,7,tone);
    circle(ctx,32,28,3,colors.ink);
  }else if(slot===4){
    box(ctx,12,12,40,37,11,tone);
    box(ctx,23,7,18,31,6,colors.ink);
    for(const x of [12,41]){
      stripe(ctx,x,8,11,11,colors.gold);
      stripe(ctx,x,19,11,3,colors.ink);
    }
  }else{
    box(ctx,10,11,44,36,6,tone);
    box(ctx,15,15,34,28,3,colors.ink);
    stripe(ctx,26,17,12,6,tone);
    stripe(ctx,23,22,11,6,tone);
    stripe(ctx,22,27,20,5,tone);
    stripe(ctx,31,31,9,5,tone);
    stripe(ctx,27,35,9,5,tone);
  }
  stripe(ctx,9,53,46,4,colors.ink);
  stripe(ctx,onRight?34:9,52,21,6,tone);
}

export function paintBoard(canvas, room, state, theme='forest', route, boats, cargo, beam, kiln, bells, sky, plate, convoy, selected, shift, lifts, comet, yard, skyline, freight, plotter, magnet) {
  const width = room.grid[0].length * cell;
  const height = room.grid.length * cell;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
  const bounds = canvas.getBoundingClientRect();
  const displayWidth = Math.max(1, Math.round(bounds.width * pixelRatio));
  const displayHeight = Math.max(1, Math.round(bounds.height * pixelRatio));
  if (canvas.width !== displayWidth) canvas.width = displayWidth;
  if (canvas.height !== displayHeight) canvas.height = displayHeight;
  const ctx = canvas.getContext('2d');
  contextThemes.set(ctx,theme);
  ctx.setTransform(displayWidth / width, 0, 0, displayHeight / height, 0, 0);
  ctx.fillStyle = ink(ctx,colors.ink);
  ctx.fillRect(0, 0, width, height);
  const waterOpen = room.water?.length && testConditions(room.water, state.values);
  const bridge = room.technique === 'bridge';
  const waterTimer = room.water?.find(([field]) => room.timers.includes(field))?.[0];
  const timer = state.values[waterTimer];

  for (const [y, row] of room.grid.entries()) {
    for (const [x, symbol] of [...row].entries()) {
      ctx.save();
      ctx.translate(x * cell, y * cell);
      if (symbol === '~') {
        if(convoy){
          const pair=winches[room.objects.findIndex(o=>o.id===selected)-3];
          const marked=state.x===x&&state.y===y||route?.tiles.some(([cx,cy])=>cx===x&&cy===y);
          drawBerth(ctx,y-1,state.values[convoy.slots[y-1]],pair?.includes('ABCDE'[y-1]),marked);
        }else drawWater(ctx, waterOpen, timer, bridge);
      } else {
        const wall = symbol === '#';
        box(ctx, 1, 1, 58, 58, 3, wall ? colors.wall : colors.floor[(x + y) % 2]);
        if (wall) {
          stripe(ctx, 6, 5, 48, 2, '#426051');
          stripe(ctx, 5, 52, 50, 3, '#11221a');
        } else if ((x * 11 + y * 17) % 4 === 0) {
          stripe(ctx, 8, 8, 2, 2, '#657963');
          stripe(ctx, 49, 49, 2, 2, '#657963');
        }
      }
      ctx.restore();
    }
  }

  if(comet)drawComet(ctx,room,comet,state.values);
  if(yard)drawYard(ctx,yard,state.values);
  if(skyline)drawSkyline(ctx,skyline,state.values);
  if(freight)drawFreight(ctx,freight,state.values);
  if(plotter)drawPlotter(ctx,plotter,state.values);
  const exitOpen = testConditions(room.exit.when, state.values);
  ctx.save();
  ctx.translate(room.exit.at[0] * cell, room.exit.at[1] * cell);
  box(ctx, 14, 5, 32, 35, 5, exitOpen ? '#33523f' : '#5b5135', exitOpen ? colors.mint : '#b99c62');
  box(ctx, 20, 10, 20, 27, 3, exitOpen ? '#1c392d' : '#51442d');
  stripe(ctx, exitOpen ? 20 : 29, 10, 2, 26, exitOpen ? colors.mint : '#b99c62');
  circle(ctx, 37, 16, 2.8, exitOpen ? colors.mint : colors.gold);
  ctx.restore();

  if(beam)paintRay(ctx,beam);
  for (const [slot,object] of room.objects.entries()) {
    ctx.save();
    if(beam&&slot>=3&&slot<=5){
      ctx.translate(object.at[0]*cell,object.at[1]*cell);
      paintMirror(ctx,slot,beam);
      ctx.restore();
      continue;
    }
    ctx.translate(object.at[0] * cell + 7, object.at[1] * cell + 1);
    ctx.scale(.76, .76);
    const coil=shift?.coils[shift.numbers.indexOf(slot+1)];
    if(magnet&&slot>=3&&slot<=5){
      drawMagnetLoad(ctx,slot,state.values[object.stateField]);
    }else if(plotter&&slot>=3&&slot<=6){
      drawPlotterKey(ctx,slot,object.actions.some(a=>testConditions(a.when,state.values)));
    }else if(freight&&slot>=3&&slot<=6){
      const f=freight.fields;
      drawFreightCrate(ctx,Number(freight.weights[slot-3]),[state.values[f.first],state.values[f.second]].includes(slot-2));
    }else if(comet&&slot>=2){
      drawObservatory(ctx,slot,comet.fields,state.values,object.actions.some(a=>testConditions(a.when,state.values)));
    }else if(lifts&&slot>=2&&slot<(lifts.timed?7:6)){
      drawLift(ctx,slot,lifts,state.values,object.actions.some(a=>testConditions(a.when,state.values)));
    }else if(coil){
      drawCoil(ctx,room.fields[coil].max/2,state.values[coil]);
    }else if(shift&&slot===2){
      drawTram(ctx,state.values[shift.phase]>0);
    }else if(convoy&&winches[slot-3]){
      drawWinch(ctx,winches[slot-3],object.actions.some(a=>testConditions(a.when,state.values)));
    }else paintDevice(ctx, room, object, state.values, undefined, boats, cargo, kiln, bells, sky, plate);
    ctx.restore();
    if(beam&&slot===6){
      ctx.save();ctx.translate(object.at[0]*cell,object.at[1]*cell);
      paintFaces(ctx,beam);
      ctx.restore();
    }
  }

  if(route?.tiles.length)paintRoute(ctx,state,route,convoy);
  ctx.save();
  const onboard=convoy&&state.x===4;
  ctx.translate(state.x*cell+(onboard?12:30),state.y*cell+(onboard?38:24));
  if(onboard)ctx.scale(.73,.73);
  circle(ctx,0,5,16,'#11251c');
  box(ctx,-13,-4,26,18,7,'#62a482');
  circle(ctx,0,-6,10,colors.mint);
  box(ctx,-6,-8,12,4,2,'#223e32');
  ctx.restore();
}
