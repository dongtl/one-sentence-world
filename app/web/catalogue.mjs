// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Catalogue layout/navigation only; never game state.
import {keepMarkerInView} from './viewport.mjs';

export function attachCatalogueViewport({catalogue,list,body,nav,previous,next,range,count,host=window}){
  let queued=false,disposed=false,reveal=false,preserveFocus=false,lastSelected;
  function update(){
    queued=false;if(disposed)return;
    const entries=[...list.querySelectorAll('.device-entry')],selected=entries.find(n=>n.getAttribute('aria-pressed')==='true');
    if(count.textContent!==String(entries.length))count.textContent=String(entries.length);
    if(selected?.dataset.objectId!==lastSelected){reveal=true;lastSelected=selected?.dataset.objectId;}
    const mode=host.document.documentElement.dataset.playLayout;
    if(mode==='wide'){
      const height=Math.max(0,catalogue.clientHeight-Math.ceil(catalogue.querySelector('summary').getBoundingClientRect().height))+'px';
      if(body.style.getPropertyValue('--catalogue-body-height')!==height)body.style.setProperty('--catalogue-body-height',height);
    }
    const active=host.document.activeElement;
    if(mode==='narrow'||!catalogue.open||!body.clientHeight){nav.hidden=true;if(nav.contains(active)){const summary=catalogue.querySelector('summary');summary.focus({preventScroll:true});if(mode==='narrow')summary.scrollIntoView({block:'center',inline:'nearest'});}return;}
    const available=list.clientHeight+(nav.hidden?0:nav.getBoundingClientRect().height),overflow=list.scrollHeight>available+1;
    nav.hidden=!overflow;
    const focusedEntry=list.contains(active)?active.closest('.device-entry'):null;
    const target=reveal?selected:preserveFocus?(focusedEntry??(!catalogue.contains(active)?selected:null)):null;
    if(target)keepMarkerInView(list,target);reveal=false;preserveFocus=false;
    const bounds=list.getBoundingClientRect();
    const visible=entries.filter(n=>{const r=n.getBoundingClientRect();return r.top>=bounds.top-1&&r.bottom<=bounds.top+list.clientHeight+1});
    const first=visible[0]??entries.find(n=>n.getBoundingClientRect().bottom>bounds.top),last=visible.at(-1)??first;
    range.textContent=entries.length?`${entries.indexOf(first)+1}–${entries.indexOf(last)+1} / ${entries.length}`:'0 / 0';
    previous.disabled=list.scrollTop<=1;next.disabled=list.scrollTop+list.clientHeight>=list.scrollHeight-1;
    if((nav.hidden&&nav.contains(active))||(active===previous&&previous.disabled)||(active===next&&next.disabled))list.focus({preventScroll:true});
  }
  function refresh(ensureSelected=false){reveal||=ensureSelected;if(!queued&&!disposed){queued=true;host.requestAnimationFrame(update)}}
  const resize=()=>{preserveFocus=true;refresh()},scroll=()=>refresh(),toggle=()=>{preserveFocus=true;refresh()};
  const observer=new host.ResizeObserver(()=>{preserveFocus=true;refresh()});for(const n of [catalogue,catalogue.querySelector('summary'),list])observer.observe(n);
  const changes=new host.MutationObserver(()=>refresh());changes.observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  const backward=()=>{list.scrollTop-=Math.max(44,list.clientHeight-44);refresh()},forward=()=>{list.scrollTop+=Math.max(44,list.clientHeight-44);refresh()};
  previous.addEventListener('click',backward);next.addEventListener('click',forward);list.addEventListener('scroll',scroll);catalogue.addEventListener('toggle',toggle);host.addEventListener('resize',resize);host.visualViewport?.addEventListener('resize',resize);refresh(true);
  return{refresh,dispose(){disposed=true;observer.disconnect();changes.disconnect();previous.removeEventListener('click',backward);next.removeEventListener('click',forward);list.removeEventListener('scroll',scroll);catalogue.removeEventListener('toggle',toggle);host.removeEventListener('resize',resize);host.visualViewport?.removeEventListener('resize',resize)}};
}
