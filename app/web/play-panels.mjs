// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. View-only state, never game commands or persistence.
import {usesBoardColumns} from './viewport.mjs';
export function attachPlayPanels({inspector,catalogue,host=window}){
  let opened=false,origin,lastMode;
  const home=catalogue.parentElement,controls=host.document.querySelector('.board-controls');
  const height=()=>host.visualViewport?.height??host.innerHeight;
  const narrow=()=>!usesBoardColumns({width:host.innerWidth,height:height()});
  function layout(){
    const mode=narrow()?'narrow':host.innerWidth<=1100?'compact':'wide';
    if(mode!==lastMode){
      const focused=host.document.activeElement,refocus=catalogue.contains(focused);
      if(mode==='narrow'&&inspector.contains(host.document.activeElement))opened=true;
      catalogue.open=mode!=='compact';lastMode=mode;
      if(mode==='compact')controls.insertBefore(catalogue,controls.querySelector('.map-intention'));
      else home.append(catalogue);
      if(refocus)(mode==='compact'?catalogue.querySelector('summary'):focused)?.focus({preventScroll:true});
    }
    host.document.documentElement.dataset.playLayout=mode;
    host.document.documentElement.dataset.shortBoard=String(mode!=='narrow'&&height()<=540);
    inspector.dataset.open=String(mode!=='narrow'||opened);
    inspector.setAttribute('role',mode==='narrow'?'dialog':'region');
    if(mode==='narrow')inspector.setAttribute('aria-modal','false');else inspector.removeAttribute('aria-modal');
  }
  function open(trigger){
    for(const panel of host.document.querySelectorAll('.sidebar>details[name="game-support"]'))panel.open=false;
    if(origin&&origin!==trigger)origin.setAttribute('aria-expanded','false');
    origin=trigger;opened=true;origin?.setAttribute('aria-expanded','true');
    const hidesFocus=!narrow()&&host.innerWidth<=1100&&catalogue.contains(host.document.activeElement);
    if(!narrow()&&host.innerWidth<=1100)catalogue.open=false;
    layout();
    if(narrow()||hidesFocus){const target=inspector.querySelector('#inspection-action:not([hidden])')??inspector.querySelector('#inspection-name');target?.focus({preventScroll:true});}
  }
  function close({restoreFocus=true}={}){
    opened=false;origin?.setAttribute('aria-expanded','false');layout();
    if(!restoreFocus)return;
    const visible=node=>node?.isConnected&&(node.checkVisibility?.()??node.getClientRects().length>0);
    const replacement=[...host.document.querySelectorAll('.map-marker,.device-entry')].find(node=>node.dataset.objectId===origin?.dataset.objectId&&visible(node));
    const target=visible(origin)?origin:replacement??catalogue.querySelector('summary');target?.focus({preventScroll:true});
  }
  function escape(){if(narrow()&&opened){close();return true;}if(!narrow()&&host.innerWidth<=1100&&catalogue.open){catalogue.open=false;catalogue.querySelector('summary')?.focus({preventScroll:true});return true;}return false;}
  host.addEventListener('resize',layout);host.visualViewport?.addEventListener('resize',layout);layout();
  return {open,close,escape,dispose(){host.removeEventListener('resize',layout);host.visualViewport?.removeEventListener('resize',layout)}};
}
export function attachFeedbackViewport(content,{host=window}={}){
  let latest;
  function reveal(){
    if(!latest?.textContent||latest.hidden)return;
    const top=latest.offsetTop,bottom=top+latest.offsetHeight;
    if(top<content.scrollTop||bottom>content.scrollTop+content.clientHeight)content.scrollTop=latest.offsetHeight>content.clientHeight?top:Math.max(0,bottom-content.clientHeight);
  }
  const observer=new host.MutationObserver(records=>{
    for(const r of records.reverse()){
      const node=(r.target.nodeType===3?r.target.parentElement:r.target).closest?.('#game-note,#hint-text,#narration-caption');
      if(node?.textContent&&!node.hidden){latest=node;reveal();break;}
    }
  });
  observer.observe(content,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});
  // A line can wrap after a resize without any text mutation.
  const resize=new host.ResizeObserver(reveal);
  resize.observe(content);
  return {dispose(){observer.disconnect();resize.disconnect()}};
}
