// Copyright Dong. Presentation geometry only, never modifies the world or saves.
export function usesBoardColumns({width,height}){
  return (width>800&&height>540)||(width>=960&&height>=480);
}
export function fitBoard({room,viewport,rects}){
  const columns=room.grid[0].length,rows=room.grid.length,desktop=usesBoardColumns(viewport);
  const byWidth=Math.min(960,Math.max(0,rects.availableWidth))/columns;
  const byHeight=desktop?Math.max(0,rects.availableHeight)/rows:Infinity;
  const cell=Math.max(24,Math.floor(Math.min(byWidth,byHeight)));
  const width=cell*columns,height=cell*rows;
  return {width,height,cell,needsScroll:width>rects.availableWidth||(desktop&&height>rects.availableHeight)};
}
export function keepMarkerInView(viewport,marker){
  if(!marker)return;
  const area=viewport.getBoundingClientRect(),target=marker.getBoundingClientRect(),right=area.left+viewport.clientWidth,bottom=area.top+viewport.clientHeight;
  if(target.left<area.left)viewport.scrollLeft+=target.left-area.left;
  else if(target.right>right)viewport.scrollLeft+=target.right-right;
  if(target.top<area.top)viewport.scrollTop+=target.top-area.top;
  else if(target.bottom>bottom)viewport.scrollTop+=target.bottom-bottom;
}
export function attachViewportLayout({getRoom,boardWrap,panel,mapViewport,header,host=window}){
  let queued=false,disposed=false;
  const roomDetails=host.document.getElementById('room-details');
  function update(){
    queued=false;if(disposed)return;
    const room=getRoom();if(!room)return;
    const viewportHeight=host.visualViewport?.height??host.innerHeight;
    const availableWidth=mapViewport.clientWidth;
    const availableHeight=mapViewport.clientHeight||Math.max(0,viewportHeight-mapViewport.getBoundingClientRect().top-80);
    const fit=fitBoard({room,viewport:{width:host.innerWidth,height:viewportHeight},rects:{availableWidth,availableHeight}});
    for(const [key,value]of [['width',fit.width+'px'],['height',fit.height+'px']])if(boardWrap.style[key]!==value)boardWrap.style[key]=value;
    mapViewport.dataset.scroll=String(fit.needsScroll);
    panel.style.setProperty('--map-slot-height',Math.max(80,availableHeight)+'px');
    keepMarkerInView(mapViewport,boardWrap.querySelector('#player-marker'));
    host.document.documentElement.style.setProperty('--header-bottom',Math.ceil(header.getBoundingClientRect().height)+'px');
    host.document.documentElement.style.setProperty('--viewport-height',viewportHeight+'px');
    const offset=host.visualViewport?.offsetTop??0;
    host.document.documentElement.style.setProperty('--viewport-offset-top',offset+'px');
    host.document.documentElement.style.setProperty('--viewport-bottom-gap',Math.max(0,host.innerHeight-viewportHeight-offset)+'px');
    const slot=mapViewport.getBoundingClientRect();
    for(const [key,value]of [['left',slot.left],['top',slot.top],['width',mapViewport.clientWidth],['height',mapViewport.clientHeight]])host.document.documentElement.style.setProperty('--map-slot-'+key,value+'px');
    if(roomDetails?.open&&host.document.documentElement.dataset.playLayout==='narrow'){
      const trigger=roomDetails.querySelector('summary').getBoundingClientRect();
      const floor=Math.max(offset,header.getBoundingClientRect().bottom)+8;
      const feedback=parseFloat(host.getComputedStyle(host.document.documentElement).getPropertyValue('--feedback-height'))||96;
      const ceiling=offset+viewportHeight-feedback-12,belowTop=trigger.bottom+6,below=ceiling-belowTop,above=trigger.top-6-floor;
      const placedBelow=below>=above&&below>=100,placedAbove=above>below&&above>=100;
      roomDetails.style.setProperty('--room-info-top',(placedBelow?belowTop:floor)+'px');
      roomDetails.style.setProperty('--room-info-height',Math.max(48,placedBelow?below:placedAbove?above:ceiling-floor)+'px');
    }
  }
  function refresh(){if(!queued&&!disposed){queued=true;host.requestAnimationFrame(update)}}
  const observer=new host.ResizeObserver(refresh);
  for(const node of [panel,mapViewport,header,host.document.querySelector('.room-intro')])if(node)observer.observe(node);
  // A new room can change its grid ratio while explicit fitted dimensions stay equal.
  let aspect=boardWrap.style.aspectRatio;
  const roomObserver=new host.MutationObserver(()=>{const next=boardWrap.style.aspectRatio;if(next!==aspect){aspect=next;refresh()}});
  roomObserver.observe(boardWrap,{attributes:true,attributeFilter:['style']});
  host.addEventListener('resize',refresh);host.visualViewport?.addEventListener('resize',refresh);host.visualViewport?.addEventListener('scroll',refresh);
  roomDetails?.addEventListener('toggle',refresh);
  host.document.fonts?.ready.then(refresh);refresh();
  return {refresh,dispose(){disposed=true;observer.disconnect();roomObserver.disconnect();roomDetails?.removeEventListener('toggle',refresh);host.removeEventListener('resize',refresh);host.visualViewport?.removeEventListener('resize',refresh);host.visualViewport?.removeEventListener('scroll',refresh)}};
}
