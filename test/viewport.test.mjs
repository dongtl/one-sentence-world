import test from 'node:test';
import assert from 'node:assert/strict';
const {fitBoard}=await import('../app/web/viewport.mjs').catch(()=>({}));
const room=(columns,rows)=>({grid:Array(rows).fill('.'.repeat(columns))});
test('desktop map fits both available width and height without changing its grid ratio',()=>{
  const fit=fitBoard({room:room(9,7),viewport:{width:1366,height:768},rects:{availableWidth:774,availableHeight:330}});
  assert(fit.height<=330);assert(fit.width<=576);assert.equal(fit.width/fit.height,9/7);assert(fit.cell>=24);assert.equal(fit.needsScroll,false);
});
test('unusually tall/dense maps retain minimum target size and explicitly allow scrolling',()=>{
  const fit=fitBoard({room:room(13,17),viewport:{width:1280,height:720},rects:{availableWidth:600,availableHeight:280}});
  assert.equal(fit.cell,24);assert.equal(fit.needsScroll,true);assert.equal(fit.width,312);assert.equal(fit.height,408);
});
test('phone maps follow available width and retain aspect, with local scroll for dense cases',()=>{
  const fit=fitBoard({room:room(9,7),viewport:{width:320,height:740},rects:{availableWidth:272,availableHeight:100}});
  assert.equal(fit.width,270);assert.equal(fit.height,210);assert.equal(fit.needsScroll,false);
  const dense=fitBoard({room:room(13,7),viewport:{width:320,height:740},rects:{availableWidth:272,availableHeight:100}});
  assert.equal(dense.width,312);assert.equal(dense.needsScroll,true);
});
