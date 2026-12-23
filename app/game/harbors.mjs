// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// The next room's number, the run seed and the cargo type are public
// before sailing. Never use the amount, a player move, or a retry number.
export function harborTarget(seed,index,field){
  if(!Number.isInteger(index)||index<3||index>1000000||!Number.isInteger(seed)||
      !['water','power'].includes(field))return;
  const mixed=Math.imul(seed^Math.imul(index,0x9e3779b1),0x85ebca6b)>>>0;
  const near=(mixed>>>31)?'water':'power';
  return field===near?{port:'near',min:8,max:10}:{port:'far',min:16,max:20};
}

export function harborSites(seed,index,field){
  const target=harborTarget(seed,index,field);
  // The introductory ferry and the two legacy cargo demos use the original pier.
  if(!target)return {manual:[1,1],bell:[6,5]};
  const variant=(Math.imul(seed,0x9e3779b1)^Math.imul(index,0x85ebca6b))>>>8;
  if(target.port==='near'){
    return variant%2?{manual:[1,1],bell:[3,3]}:{manual:[2,1],bell:[4,4]};
  }
  return {manual:[1,1],bell:[5+variant%3,5]};
}

export function harborName(port,en){
  if(port==='near')return en?'Near harbor':'近港';
  if(port==='far')return en?'Far harbor':'远港';
  return '';
}
