(function(root){
'use strict';
// Rules: every block carries a closed slot cut along its own cells. A floor pin sits in the slot and never
// leaves it. The slot is a small graph over the block's cell centres (straight, square loop, L, Z, T…), so
// a block can only move to positions where the pin is still on a slot cell, travelling along slot links.
const DIRS={R:[1,0],L:[-1,0],D:[0,1],U:[0,-1]};
const copy=s=>({...s,car:{...s.car},blocks:s.blocks.map(b=>({...b,pin:b.pin?{...b.pin}:null}))});
// Rectangle overlap kept for the car and for callers that only need bounding boxes.
function overlaps(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function cellsOf(b){return b.cells?b.cells.map(([x,y])=>[b.x+x,b.y+y]):(()=>{const r=[];for(let x=0;x<b.w;x++)for(let y=0;y<b.h;y++)r.push([b.x+x,b.y+y]);return r;})();}
function rectHas(r,x,y){return x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;}
function blockHas(b,x,y){const rx=x-b.x,ry=y-b.y;if(!rectHas({x:0,y:0,w:b.w,h:b.h},rx,ry))return false;return !b.cells||b.cells.some(c=>c[0]===rx&&c[1]===ry);}
function cellsOverlap(a,b){return overlaps(a,b)&&cellsOf(a).some(([x,y])=>blockHas(b,x,y));}
function wallAt(level,x,y){return level.walls.some(w=>w[0]===x&&w[1]===y);}
function clear(level,s,b,ignore){
 for(const [x,y] of cellsOf(b)){
  if(x<0||y<0||x>=level.w||y>=level.h)return false;
  if(rectHas(s.car,x,y)||wallAt(level,x,y))return false;
 }
 return !s.blocks.some((o,i)=>i!==ignore&&cellsOverlap(b,o));
}
function drive(level,s){
 while(s.car.x<level.w){
  const nx=s.car.x+s.car.w,y=s.car.y;
  if(nx<level.w&&(s.blocks.some(b=>blockHas(b,nx,y))||wallAt(level,nx,y)))break;
  s.car.x++;
 }
 s.won=s.car.x>=level.w;return s;
}
function initial(level){return drive(level,{car:{x:0,y:level.row,w:2,h:1},blocks:level.blocks.map(b=>({...b,pin:b.pin?{...b.pin}:null})),won:false});}
// Slot graph helpers. slot.cells are relative cells; slot.links are index pairs.
function slotIndex(slot,x,y){return slot.cells.findIndex(c=>c[0]===x&&c[1]===y);}
function linked(slot,a,b){return slot.links.some(([p,q])=>(p===a&&q===b)||(p===b&&q===a));}
// One cell of travel without letting the car react: used inside a single drag.
function slide(level,s,index,dir){
 if(s.won||!DIRS[dir]||!s.blocks[index])return null;
 const [dx,dy]=DIRS[dir],b=s.blocks[index];
 if(!b.pin||!b.slot)return null;
 const rx=b.pin.x-b.x,ry=b.pin.y-b.y,from=slotIndex(b.slot,rx,ry),to=slotIndex(b.slot,rx-dx,ry-dy);
 if(from<0||to<0||!linked(b.slot,from,to))return null;
 const n={...b,x:b.x+dx,y:b.y+dy};
 if(!clear(level,s,n,index))return null;
 const next=copy(s);next.blocks[index]=n;return next;
}
function step(level,s,index,dir){const n=slide(level,s,index,dir);return n?drive(level,n):null;}
// Follow a path of directions (e.g. "UUR"); the car only drives once the block is released.
function movePath(level,s,index,path){let n=s,done='';for(const d of path){const t=slide(level,n,index,d);if(!t)break;n=t;done+=d;}return done?{state:drive(level,n),steps:done.length,path:done}:null;}
function move(level,s,index,dir,count=1){return movePath(level,s,index,dir.repeat(Math.max(1,Math.min(count,64))));}
// Every position block `index` can reach in one drag, with the shortest slot path to it.
function reach(level,s,index){
 const out=[],seen=new Set([s.blocks[index].x+','+s.blocks[index].y]),queue=[{s,path:''}];
 for(let h=0;h<queue.length;h++){const q=queue[h];for(const d of Object.keys(DIRS)){const n=slide(level,q.s,index,d);if(!n)continue;const b=n.blocks[index],k=b.x+','+b.y;if(seen.has(k))continue;seen.add(k);const item={s:n,path:q.path+d,x:b.x,y:b.y};queue.push(item);out.push(item);}}
 return out;
}
function key(s){return s.car.x+'|'+s.blocks.map(b=>b.x+','+b.y).join(';');}
// Breadth-first search where one action = one drag of one block to any reachable spot.
function* search(level,start,limit=90000){
 if(start.won)return [];
 const queue=[{s:start,parent:-1,action:null}],seen=new Set([key(start)]);let head=0;
 while(head<queue.length&&queue.length<limit){
  const at=head++,node=queue[at];
  for(let i=0;i<node.s.blocks.length;i++)for(const r of reach(level,node.s,i)){
   const n=drive(level,copy(r.s)),k=key(n);if(seen.has(k))continue;seen.add(k);
   queue.push({s:n,parent:at,action:{i,p:r.path}});
   if(n.won){let p=queue.length-1,path=[];while(queue[p].parent>=0){path.push(queue[p].action);p=queue[p].parent;}return path.reverse();}
  }
  if(head%200===0)yield {visited:head,queued:queue.length};
 }
 // null = every reachable state was checked and none wins (truly stuck); undefined = gave up at the search limit.
 return head>=queue.length?null:undefined;
}
function solve(level,s=initial(level),limit){const g=search(level,s,limit);let r;do{r=g.next();}while(!r.done);return r.value;}
const api={DIRS,copy,overlaps,drive,cellsOf,blockHas,cellsOverlap,initial,slide,step,move,movePath,reach,key,search,solve,slotIndex,linked};root.BoltEngine=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
