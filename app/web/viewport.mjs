// Copyright Dong. Presentation geometry only, never modifies the world or saves.
export function fitBoard({room,viewport,rects}){
  const columns=room.grid[0].length,rows=room.grid.length,desktop=viewport.width>800;
  const byWidth=Math.min(576,Math.max(0,rects.availableWidth))/columns;
  const byHeight=desktop?Math.max(0,rects.availableHeight)/rows:Infinity;
  const cell=Math.max(24,Math.floor(Math.min(byWidth,byHeight)));
  const width=cell*columns,height=cell*rows;
  return {width,height,cell,needsScroll:width>rects.availableWidth||(desktop&&height>rects.availableHeight)};
}
export function attachViewportLayout({getRoom,boardWrap,panel,mapViewport,header,host=window}){
  let queued=false,disposed=false;
  function update(){
    queued=false;if(disposed)return;
    const room=getRoom();if(!room)return;
    const p=panel.getBoundingClientRect(),area=mapViewport.getBoundingClientRect();
    const styles=host.getComputedStyle(panel);
    const chrome=p.height-area.height;
    const availableWidth=panel.clientWidth-parseFloat(styles.paddingLeft)-parseFloat(styles.paddingRight);
    const availableHeight=host.innerHeight-(p.top+host.scrollY)-chrome-24-18;
    const fit=fitBoard({room,viewport:{width:host.innerWidth,height:host.innerHeight},rects:{availableWidth,availableHeight}});
    for(const [key,value]of [['width',fit.width+'px'],['height',fit.height+'px']])if(boardWrap.style[key]!==value)boardWrap.style[key]=value;
    mapViewport.dataset.scroll=String(fit.needsScroll);
    host.document.documentElement.style.setProperty('--header-bottom',Math.ceil(header.getBoundingClientRect().height)+'px');
  }
  function refresh(){if(!queued&&!disposed){queued=true;host.requestAnimationFrame(update)}}
  const observer=new host.ResizeObserver(refresh);
  for(const node of [panel,mapViewport,header,host.document.querySelector('.room-intro')])if(node)observer.observe(node);
  // A new room can change its grid ratio while explicit fitted dimensions stay equal.
  let aspect=boardWrap.style.aspectRatio;
  const roomObserver=new host.MutationObserver(()=>{const next=boardWrap.style.aspectRatio;if(next!==aspect){aspect=next;refresh()}});
  roomObserver.observe(boardWrap,{attributes:true,attributeFilter:['style']});
  host.addEventListener('resize',refresh);host.visualViewport?.addEventListener('resize',refresh);
  host.document.fonts?.ready.then(refresh);refresh();
  return {refresh,dispose(){disposed=true;observer.disconnect();roomObserver.disconnect();host.removeEventListener('resize',refresh);host.visualViewport?.removeEventListener('resize',refresh)}};
}
