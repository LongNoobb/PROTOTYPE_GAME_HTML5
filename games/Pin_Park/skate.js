/* Skate trick poses are visual only; the pinned-block puzzle remains authoritative. */
(function(root){
'use strict';
const tricks=Object.freeze([
 {id:'ollie',name:'OLLIE'}, {id:'kickflip',name:'KICKFLIP'},
 {id:'heelflip',name:'HEELFLIP'}, {id:'shove-it',name:'POP SHOVE-IT'},
 {id:'frontside-360',name:'FRONTSIDE 360'}
].map(Object.freeze));
function createBag(random=Math.random){
 let bag=[],last=null;
 return ()=>{
  if(!bag.length){bag=tricks.slice();for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
   if(bag[bag.length-1].id===last)[bag[0],bag[bag.length-1]]=[bag[bag.length-1],bag[0]];}
  const trick=bag.pop();last=trick.id;return trick;
 };
}
function pose(id,t){
 t=Math.max(0,Math.min(1,t));
 const u=Math.max(0,Math.min(1,(t-.12)/.76)),spin=u*u*(3-2*u),tuck=Math.sin(Math.PI*t);
 const p={boardRoll:0,boardYaw:0,riderYaw:0,boardPitch:-.15*Math.sin(2*Math.PI*t),tuck,feetLift:0};
 if(id==='kickflip'||id==='heelflip'){p.boardRoll=(id==='kickflip'?1:-1)*Math.PI*2*spin;p.feetLift=.22*tuck;}
 if(id==='shove-it'){p.boardYaw=Math.PI*spin;p.feetLift=.18*tuck;}
 if(id==='frontside-360'){p.boardYaw=p.riderYaw=Math.PI*2*spin;}
 return p;
}
// A quiet four-second balance / breathing loop. Feet and deck stay planted.
function idle(time,weight=1){
 const p=pose('ollie',0),a=time*Math.PI/2,w=Math.max(0,Math.min(1,weight));
 p.idleSway=.055*Math.sin(a)*w;
 p.idleBreath=.10*(1-Math.cos(a*2))*w;
 p.idleArms=.065*Math.sin(a+.5)*w;
 p.idleLook=.10*Math.sin(a)*w;
 return p;
}
const api={tricks,createBag,pose,idle};
if(typeof module==='object'&&module.exports)module.exports=api;else root.SkateTricks=api;
})(typeof globalThis!=='undefined'?globalThis:this);
