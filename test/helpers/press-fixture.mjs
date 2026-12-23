// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {puzzleFact} from './puzzle-fixtures.mjs';

// A previous solver witness operated a selector twice, independently of its name.
export function pressRequest(){
  const recent={v:1,mechanics:'deadbeef00000000',strategy:'cafebabe00000000',
    profile:'exchange+ordering+resource+routing+timed',interactions:5,decisions:3,tier:1,
    title:'A renamed room',family:'routing',pattern:'abcbd'};
  return {protocolVersion:2,qualityVersion:1,seed:20261204,index:1,remembered:puzzleFact(),history:[recent],
    director:{version:1,mode:'routing'},generationMode:'offline'};
}

export const paths=[
  {keys:['waterValve','press','waterValve','press','dispatch'],water:3,power:0,keep:'water'},
  {keys:['powerValve','press','powerValve','vent','press','dispatch'],water:1,power:2,keep:'power'}
];
