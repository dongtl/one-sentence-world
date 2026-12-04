// Copyright Dong. Presentation geometry only, never modifies the world or saves.
export function fitBoard({room,viewport,rects}){
  const columns=room.grid[0].length,rows=room.grid.length,desktop=viewport.width>800&&viewport.height>540;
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
  }
  function refresh(){if(!queued&&!disposed){queued=true;host.requestAnimationFrame(update)}}
  const observer=new host.ResizeObserver(refresh);
  for(const node of [panel,mapViewport,header,host.document.querySelector('.room-intro')])if(node)observer.observe(node);
  // A new room can change its grid ratio while explicit fitted dimensions stay equal.
  let aspect=boardWrap.style.aspectRatio;
  const roomObserver=new host.MutationObserver(()=>{const next=boardWrap.style.aspectRatio;if(next!==aspect){aspect=next;refresh()}});
  roomObserver.observe(boardWrap,{attributes:true,attributeFilter:['style']});
  host.addEventListener('resize',refresh);host.visualViewport?.addEventListener('resize',refresh);host.visualViewport?.addEventListener('scroll',refresh);
  host.document.fonts?.ready.then(refresh);refresh();
  return {refresh,dispose(){disposed=true;observer.disconnect();roomObserver.disconnect();host.removeEventListener('resize',refresh);host.visualViewport?.removeEventListener('resize',refresh);host.visualViewport?.removeEventListener('scroll',refresh)}};
}
