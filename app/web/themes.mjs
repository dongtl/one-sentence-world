// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Visual preference only; no game/asset mutation.
export const THEME_KEY='one-sentence-world/theme';
export const THEME_IDS=Object.freeze(['forest','graphite','paper']);
const backgrounds={forest:'#101913',graphite:'#141b26',paper:'#f5f0e6'};
export function readTheme(storage){try{const id=storage?.getItem(THEME_KEY);return THEME_IDS.includes(id)?id:'graphite'}catch{return 'graphite'}}
export function createThemeController({storage,document,onChange=()=>{}}={}){
  let current=readTheme(storage),saved=true;
  function apply(){if(document?.documentElement)document.documentElement.dataset.theme=current;document?.querySelector?.('meta[name="theme-color"]')?.setAttribute('content',backgrounds[current]);}
  apply();
  return {current:()=>current,saved:()=>saved,set(id){
    if(!THEME_IDS.includes(id))return false;
    current=id;apply();try{storage?.setItem(THEME_KEY,id);saved=Boolean(storage?.setItem)}catch{saved=false}onChange(id);return true;
  }};
}
const scene={
  graphite:{'#283e34':'#303d50','#2c4438':'#35435a','#1d3128':'#223044','#101d17':'#111923',
    '#d5f8b5':'#a6ccff','#91dae1':'#90d6ea','#f0c889':'#f1c48c','#11221a':'#162334',
    '#1e3230':'#1e2d42','#89a395':'#94a4bf','#79cbd3':'#78c8e4','#b98061':'#ba8c78','#edf0cd':'#dce8f8'},
  paper:{'#283e34':'#e8dfcf','#2c4438':'#f0e7d7','#1d3128':'#cfc4b0','#101d17':'#3d3c37',
    '#d5f8b5':'#416b91','#91dae1':'#277e97','#f0c889':'#a36e25','#11221a':'#b6aa94',
    '#11251c':'#c7bca7','#223e32':'#eaf1f7','#426051':'#a79b85','#657963':'#c5b79d',
    '#1e3230':'#41494e','#89a395':'#708498','#79cbd3':'#3c8da6','#b98061':'#9c684d','#edf0cd':'#b49b6e'}
};
export function resolveSceneColor(color,theme='forest'){
  if(!scene[theme]||typeof color!=='string'||!/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(color))return color;
  const hex=color.slice(0,7).toLowerCase(),alpha=color.slice(7);
  if(scene[theme][hex])return scene[theme][hex]+alpha;
  const [r,g,b]=[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16));
  // Existing green pigments become cool neutral pigments. Water/amber retain their roles.
  if(g>r&&g>=b){const luminance=r*.213+g*.715+b*.072;const channels=theme==='graphite'?[.88,1,1.14]:[.94,1,1.06];
    return '#'+channels.map(factor=>Math.max(0,Math.min(255,Math.round(luminance*factor))).toString(16).padStart(2,'0')).join('')+alpha;}
  return color;
}
