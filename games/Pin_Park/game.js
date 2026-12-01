/* Original Canvas art; no remote assets or runtime dependencies. */
(()=>{'use strict';
const E=BoltEngine,L=BoltLevels,$=id=>document.getElementById(id),canvas=$('game');let ctx=canvas.getContext('2d');
// Per block colour: top, front wall, top highlight, right wall / badge letter.
const COLORS=[['#5fd8de','#2fa7b8','#c8ffff','#1f8398'],['#ffd35c','#e0992c','#fff2b0','#b8721a'],['#b98af2','#8150c9','#e8d6ff','#6234a8'],['#ff9f7a','#dc6b4e','#ffdcc6','#b44c34'],['#7fb4f7','#4e7fcd','#cfe6ff','#3561a8'],['#a9dc5e','#6fa834','#e4f7c1','#4f8a1f'],['#f79bc2','#cc5f95','#ffdcec','#a63f74']];
const V={R:[1,0],L:[-1,0],D:[0,1],U:[0,-1]},NAMES={R:'phải ↘',L:'trái ↖',D:'xuống ↙',U:'lên ↗'};
let levelIndex=0,level,state,selected=-1,moves=0,history=[],anim=null,hintAction=null,drag=null,busy=false,lost=false,toastTimer,searchToken=0,stuckToken=0,autoToken=0,autoOn=false,autoInfo='',soundOn=false,audioContext;
const SHAPE_NAMES={I:'thẳng',O:'vuông',L:'chữ L',Z:'chữ Z',T:'chữ T'},TOTAL=L.length;
const slotName=b=>b.slot.shape&&b.slot.shape!=='I'?SHAPE_NAMES[b.slot.shape]:(b.slot.axis==='x'?'ngang':'dọc');
const shaped=b=>b.slot.shape&&b.slot.shape!=='I';
// "UUR" → "lên ↗ 2 ô → phải ↘ 1 ô"
function describe(path){const runs=[];for(const d of path){if(runs.length&&runs[runs.length-1].d===d)runs[runs.length-1].n++;else runs.push({d,n:1});}return runs.map(r=>`${NAMES[r.d]} ${r.n} ô`).join(' → ');}
let scale=1,ox=0,oy=0,cssW=800,cssH=760;
let completed={},last=0;try{const save=JSON.parse(localStorage.getItem('pinpark.v4')||localStorage.getItem('boltaway.v4')||'{}');completed=save.completed||{};last=save.last||0;}catch{}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function save(){try{localStorage.setItem('pinpark.v4',JSON.stringify({completed,last:levelIndex}));}catch{}}
// Phone haptics (Android; iOS Safari has no vibrate and ignores this).
function haptic(type){const p={move:12,blocked:[18,40,18],win:[30,60,30,60,80],lose:[90,50,90]}[type];if(p&&navigator.vibrate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)try{navigator.vibrate(p);}catch{}}
function sound(type){haptic(type);if(!soundOn)return;try{audioContext??=new(window.AudioContext||window.webkitAudioContext)();if(audioContext.state==='suspended')audioContext.resume();const o=audioContext.createOscillator(),g=audioContext.createGain(),t=audioContext.currentTime;o.type='sine';const F={win:[660,1100],lose:[300,90],jump:[420,900],land:[170,55]}[type]||[340,210];o.frequency.setValueAtTime(F[0],t);o.frequency.exponentialRampToValueAtTime(F[1],t+(type==='lose'?.3:.13));g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(g);g.connect(audioContext.destination);o.start(t);o.stop(t+.2);}catch{}}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2700);}
// ---- Hop into the next playground court.
const EXIT_ROLL=1000,EXIT_FLIGHT=1000,IT={land:1150,settle:1500};
const nextTrick=SkateTricks.createBag();
let intro=null,introToken=0,riderStance=0,idleBlend=0;
function loadLevel(n,withIntro=false){autoToken++;autoOn=false;searchToken++;stuckToken++;busy=false;clearTimeout(toastTimer);$('toast').classList.remove('show');lost=false;levelIndex=Math.max(0,Math.min(TOTAL-1,n));level=L[levelIndex];state=E.initial(level);moves=0;history=[];anim=null;selected=-1;hintAction=null;drag=null;parts=[];
 const token=++introToken;intro=null;idleBlend=0;
 $('trick-callout').hidden=true;
 if(withIntro&&!reduced){const roll=Math.max(1,state.car.x)*110;intro={start:performance.now(),roll,end:Math.max(IT.settle,IT.land+90+roll)+60};busy=true;
  setTimeout(()=>{if(token!==introToken)return;intro=null;busy=false;sync();render();},intro.end);}
 save();sync();if(cssW>1)layout();render();}
const clamp01=v=>Math.max(0,Math.min(1,v)),easeInOut=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
// Hop in from the park path, then roll along the new lane.
function introPose(now){
 const el=now-intro.start,progress=clamp01(el/IT.land),landed=el>=IT.land;
 const d=clamp01((el-IT.land)/(IT.settle-IT.land)),squash=landed?1-.2*Math.pow(1-d,2)*Math.cos(d*Math.PI*3):1;
 const roll=clamp01((el-IT.land-90)/intro.roll);
 const x=landed?state.car.x*(1-Math.pow(1-roll,3)):-2.15*(1-progress);
 const z=64*(1-progress)+110*4*progress*(1-progress);
 const skate=SkateTricks.pose('ollie',landed?0:progress);skate.boardYaw=skate.riderYaw=riderStance;
 return {el,cam:{x:0,y:0},x,z,tilt:landed?0:-.12+.24*progress,squash,air:!landed,moving:!landed||state.car.x>0&&roll<1,landed,progress,skate};
}
// The puzzle state is already won, but its visual exit finishes before the result appears.
function exitPose(now){
 if(!anim?.exit)return null;
 const el=now-anim.start,air=el>=anim.exit.takeoff,t=clamp01((el-anim.exit.takeoff)/EXIT_FLIGHT),edge=level.w-1.05;
 const roll=clamp01((el-anim.blockTime*.75)/(anim.exit.takeoff-anim.blockTime*.75));
 const x=air?edge+3*t:anim.old.car.x+(edge-anim.old.car.x)*roll;
 const z=air?120*Math.sin(Math.PI*t)+24*t:0,skate=SkateTricks.pose(anim.exit.trick.id,t);
 skate.boardYaw+=anim.exit.baseYaw;skate.riderYaw+=anim.exit.baseYaw;
 const sx=ox+P(x+1,level.row+.5,z).x*scale,margin=Math.min(68,cssW*.18);
 const cam={x:Math.min(0,(cssW-margin-sx)/scale),y:0};
 return {el,x,z,cam,air,moving:true,progress:t,skate,trick:anim.exit.trick,tilt:air?-.1+.2*t:0,squash:air?1:1-.16*Math.pow(clamp01((roll-.8)/.2),2)};
}
function sync(){
 $('level-number').textContent=String(levelIndex+1).padStart(2,'0');$('floor').textContent=levelIndex+1;$('level-total').textContent='/ '+TOTAL;$('moves').textContent=moves;
 $('level-title').textContent=level.name;$('level-tip').textContent=level.tip;$('tag').textContent=level.tag;
 $('progress').innerHTML=L.map((_,i)=>`<i class="${completed[i]?'done':''} ${i===levelIndex?'active':''}"></i>`).join('');
 $('undo').disabled=!history.length||busy||lost||autoOn;$('hint').disabled=busy||state.won||lost||autoOn;
 $('auto').disabled=!autoOn&&(busy||state.won||lost);$('auto').classList.toggle('running',autoOn);$('auto').querySelector('span').textContent=autoOn?'Dừng':'Tự giải';$('auto').setAttribute('aria-pressed',String(autoOn));
 const b=state.blocks[selected];$('selected-name').textContent=b?`Khối ${b.id} · Rãnh ${slotName(b)} · Chốt cố định`:'Chọn khối hoặc kéo trực tiếp trên bàn';
 document.querySelectorAll('[data-dir]').forEach(el=>{el.disabled=!b||busy||autoOn||state.won||lost||!E.step(level,state,selected,el.dataset.dir);});
 const teach=levelIndex>0&&levelIndex<4&&!moves&&!b&&!hintAction&&!lost&&!autoOn&&!intro; // teaching levels: rule tip until the first move
 const tut=levelIndex===0&&!autoOn&&!lost&&!hintAction?(moves?'Tuyệt! Làn đã trống · Skater tự trượt ra lối thoát':'Khối xanh đang chặn đường trượt · Kéo nó lên 1 ô theo rãnh để mở đường'):'';
 $('stage-tip').textContent=intro?`Sân chơi ${levelIndex+1} · Skater đang vào sân…`:autoOn&&autoInfo?autoInfo:lost?'Kẹt rồi · Bạn đã thua màn này. Bấm Chơi lại để thử lại.':tut?tut:hintAction?`Khối ${state.blocks[hintAction.i].id}: kéo ${describe(hintAction.p)}`:
  b?(shaped(b)?`Rãnh ${slotName(b)} · Kéo theo đường rãnh, rẽ được ở góc · Chốt luôn giữ khối`:`Rãnh ${slotName(b)} · Hai đầu kín · Chốt luôn giữ khối`):level.tip;
 $('stage-tip').classList.toggle('idle',!(tut||autoOn&&autoInfo||teach)); // .idle hides the tip on phones only
}
function select(i){selected=i;hintAction=null;sync();render();}
// path: a string of directions along the slot ("U", "UUR"…); act(i,'R',3) is kept for straight swipes.
function act(i,path,n=1){
 if(busy||state.won||lost||$('modal').open)return false;
 if(path.length===1&&n>1)path=path.repeat(n);
 const result=E.movePath(level,state,i,path);if(!result){toast('Hướng này bị chốt hoặc vật cản chặn lại.');sound('blocked');return false;}
 const old=E.copy(state);history.push({state:old,moves,selected});state=result.state;selected=i;moves++;hintAction=null;searchToken++;stuckToken++;
 sound('move');
 // Waypoints let the block follow the slot around its corners instead of cutting across the pin.
 const pts=[{x:old.blocks[i].x,y:old.blocks[i].y}];for(const d of result.path){const p=pts[pts.length-1];pts.push({x:p.x+V[d][0],y:p.y+V[d][1]});}
 const blockTime=reduced?0:150+85*result.steps,exit=state.won&&!reduced?{takeoff:blockTime+EXIT_ROLL,trick:nextTrick(),baseYaw:riderStance}:null;
 const duration=reduced?0:exit?exit.takeoff+EXIT_FLIGHT:blockTime+(state.car.x!==old.car.x?380:0);
 anim={old,next:E.copy(state),start:performance.now(),duration,blockTime,i,pts,exit};busy=duration>0;sync();render();
 const wonState=state,moved=state.blocks[i];setTimeout(()=>{if(state===wonState)dust(moved);},blockTime);
 setTimeout(()=>{if(state!==wonState)return;busy=false;anim=null;sync();render();if(state.won)win();else checkStuck();},duration+20);return true;
}
// Being stuck loses the level: once no sequence of slides can free the car, the board freezes.
async function checkStuck(){
 const token=++stuckToken,at=state,g=E.search(level,E.copy(state),60000);let r;
 do{r=g.next();if(!r.done)await new Promise(res=>setTimeout(res,0));if(token!==stuckToken||state!==at)return;}while(!r.done);
 if(r.value===null)lose();
}
const SPARK='<svg class="spark" viewBox="0 0 24 24"><path d="M12 0C13 8 16 11 24 12 16 13 13 16 12 24 11 16 8 13 0 12 8 11 11 8 12 0Z"/></svg>';
const banner=(t,cls='')=>`<div class="banner ${cls}"><span>${t}</span></div>`;
function result(win){
 const medal=win?`<svg class="medal" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="star-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4b0"/><stop offset=".5" stop-color="#ffcf3d"/><stop offset="1" stop-color="#f29a1c"/></linearGradient></defs><path d="M60 8 75 41l36 4-27 25 8 36-32-19-32 19 8-36L9 45l36-4Z" fill="url(#star-fill)" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="M60 26 69 46l20 3" fill="none" stroke="#fffbe0" stroke-width="5" stroke-linecap="round" opacity=".85"/></svg>`
  :`<svg class="medal" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="lose-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb3c7"/><stop offset="1" stop-color="#e64d75"/></linearGradient></defs><circle cx="60" cy="60" r="46" fill="url(#lose-fill)" stroke="#fff" stroke-width="7"/><path d="M42 42l36 36M78 42 42 78" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="M34 44a30 30 0 0 1 18-16" stroke="#ffe3eb" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
 const sparks=win?[[18,22,0],[78,14,.5],[86,70,1],[10,72,.8]].map(([x,y,d])=>SPARK.replace('class="spark"',`class="spark" style="left:${x}%;top:${y}%;animation-delay:${d}s"`)).join(''):'';
 return `<div class="result ${win?'':'lose'}" aria-hidden="true"><i class="rays"></i><i class="glow"></i>${medal}${sparks}</div>`;
}
function lose(){
 lost=true;selected=-1;hintAction=null;drag=null;sound('lose');sync();render();
 modal(`${banner('KẸT RỒI!','cyan')}${result(false)}<p class="lead">Skater đã chặn mất lối ở màn ${levelIndex+1}.<br>Từ thế này không còn đường thoát.</p><div class="win-stats"><div><b>${moves}</b><span>THAO TÁC</span></div></div><button class="cta" id="retry">Chơi lại màn này</button><button class="secondary" id="lose-levels">Chọn màn khác</button>`);
 $('retry').onclick=()=>{closeModal();loadLevel(levelIndex);};$('lose-levels').onclick=showLevels;
}
function undo(){if(!history.length||busy||lost||autoOn)return;searchToken++;stuckToken++;const h=history.pop();state=h.state;moves=h.moves;selected=h.selected;hintAction=null;anim=null;sync();render();}
function modal(html){$('modal-content').innerHTML=html;$('modal-content').scrollTop=0;if(!$('modal').open)$('modal').showModal();$('modal-content').focus({preventScroll:true});}
function closeModal(){$('modal').close();canvas.focus({preventScroll:true});}
// Called only after the exit trick is complete (immediately with reduced motion).
function win(){completed[levelIndex]=Math.min(completed[levelIndex]??Infinity,moves);save();sound('win');sync();confetti();if(!$('modal').open)showWin();}
function showWin(){
 const all=Object.keys(completed).length===TOTAL,lastLevel=levelIndex>=TOTAL-1,best=BoltSolutions[levelIndex]?.length,perfect=best&&moves<=best;
 modal(`${banner(all?'CHINH PHỤC SÂN CHƠI!':perfect?'HOÀN HẢO!':'ĐƯỜNG ĐÃ MỞ!')}${result(true)}<p class="lead">Skater đã ra khỏi màn ${levelIndex+1}.<br>${!lastLevel?'Một sân chơi mới đang chờ bạn.':'Bạn đã đến màn cuối của bản thử.'}</p><div class="win-stats"><div><b>${moves}</b><span>THAO TÁC</span></div>${best?`<div class="best"><b>${best}</b><span>TỐI ƯU</span></div>`:''}<div><b>${Object.keys(completed).length}/${TOTAL}</b><span>HOÀN THÀNH</span></div></div><button class="cta" id="next">${!lastLevel?'Sang sân mới':'Chọn màn chơi'}</button><button class="secondary" id="replay-win">Chơi lại màn này</button>`);
 $('next').onclick=()=>{closeModal();if(!lastLevel)loadLevel(levelIndex+1,true);else showLevels();};$('replay-win').onclick=()=>{closeModal();loadLevel(levelIndex);};
}
function showLevels(){modal(`${banner('CHỌN SÂN CHƠI')}<p class="lead">${Object.keys(completed).length}/${TOTAL} màn đã mở đường trượt. Chọn bất kỳ màn nào để chơi.</p><div class="level-grid">${L.map((l,i)=>`<button data-level="${i}" class="${completed[i]?'done':''} ${i===levelIndex?'current':''}" aria-label="Màn ${i+1}: ${l.name}${completed[i]?', đã hoàn thành':''}">${i+1}${completed[i]?'<small>✓</small>':''}</button>`).join('')}</div>`);document.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{closeModal();loadLevel(+b.dataset.level,true);});}
function help(){modal(`${banner('CÁCH CHƠI')}<div class="help-diagram" aria-hidden="true"><i class="mini-block"></i><span>⇄</span><i class="mini-block"></i></div><div class="help-list"><p><b>1. Chốt luôn giữ khối.</b> Chốt gắn cố định vào sàn và không bao giờ rời khỏi rãnh trên khối.</p><p><b>2. Chỉ trượt trong rãnh.</b> Khối có rãnh ngang chỉ trượt trái/phải; khối có rãnh dọc chỉ trượt lên/xuống. Hai đầu rãnh đều kín: tới đầu rãnh là dừng.</p><p><b>Rãnh gấp khúc.</b> Khối hình <b>vuông, chữ L, chữ Z, chữ T</b> có rãnh chạy theo hình của khối. Khối đi theo đường rãnh và rẽ ở các góc: rãnh vuông là một vòng kín quanh chốt, rãnh chữ T có ngã ba. Một lần kéo theo rãnh, kể cả qua góc, tính là một thao tác.</p><p><b>Coi chừng skater.</b> Skater tự trượt tới khi gặp vật cản và không lùi. Mở đường sai thứ tự có thể khiến skater chặn mất chỗ khối khác cần đi qua. <b>Kẹt là thua luôn</b>: không hoàn tác được, phải chơi lại màn.</p><p><b>3. Mở làn cho skater.</b> Dời các khối trong hành trình cho phép để đường phía trước skater trống. Skater tự trượt ra, mọi chốt vẫn nằm trong rãnh.</p><p><b>Trick khi ra khỏi sân.</b> Khi tới cuối làn trượt, skater bật nhảy ra lối đi và thực hiện một trick rồi mới hiện bảng thắng. Skater thực hiện ngẫu nhiên một trong 5 trick: Ollie, Kickflip, Heelflip, Pop Shove-it hoặc Frontside 360. Trượt đủ 5 trick rồi xáo lại. Sang màn mới, skater đáp xuống bàn chơi bình thường. Trick không đổi luật giải đố.</p><p>Chuột/cảm ứng: kéo khối đến ô mong muốn. Bàn phím: Tab chọn khối khi bàn có focus; phím mũi tên để trượt; Z hoàn tác; R chơi lại.</p></div><button class="cta" id="understood">Bắt đầu trượt!</button>`);$('understood').onclick=closeModal;}
// Route from the current state: replay the stored BFS solution if we are still on it, else search. false = cancelled.
async function findRoute(token){
 let route=null,s=E.initial(level);const known=BoltSolutions[levelIndex];
 if(known){for(let j=0;j<known.length;j++){if(E.key(s)===E.key(state)){route=known.slice(j);break;}const m=E.movePath(level,s,known[j].i,known[j].p);if(!m)break;s=m.state;}}
 if(!route){const g=E.search(level,E.copy(state),120000);let r;do{r=g.next();if(!r.done)await new Promise(resolve=>setTimeout(resolve,0));if(token!==searchToken)return false;}while(!r.done);route=r.value;}
 return token===searchToken?route:false;
}
async function hint(){
 if(busy||state.won||lost||autoOn)return;const token=++searchToken;busy=true;sync();$('stage-tip').textContent='Đang tìm một đường thoát từ vị trí hiện tại…';$('stage-tip').classList.remove('idle');
 const route=await findRoute(token);
 if(route===false)return;busy=false;if(route?.length){hintAction=route[0];selected=route[0].i;toast(`Kéo khối ${state.blocks[selected].id} ${describe(hintAction.p)}.`);}else{toast('Chưa tìm được lời giải trong giới hạn tìm kiếm. Hãy hoàn tác hoặc chơi lại.');}sync();render();
}
// Auto-solve: play the shortest route from the current position one drag at a time. Press again to stop.
const wait=ms=>new Promise(res=>setTimeout(res,ms));
function stopAuto(){if(!autoOn)return;autoToken++;autoOn=false;autoInfo='';hintAction=null;sync();render();}
async function autoSolve(){
 if(autoOn){stopAuto();return;}
 if(busy||state.won||lost||$('modal').open)return;
 const token=++autoToken,search=++searchToken;autoOn=true;busy=true;hintAction=null;autoInfo='Tự giải · đang tìm đường thoát…';sync();render();
 const route=await findRoute(search);
 if(token!==autoToken)return;busy=false;
 if(!route?.length){autoOn=false;autoInfo='';sync();toast('Không tìm được lời giải từ vị trí này. Hãy hoàn tác hoặc chơi lại.');return;}
 for(let k=0;k<route.length;k++){
  const a=route[k];hintAction=a;selected=a.i;autoInfo=`Tự giải · bước ${k+1}/${route.length} · khối ${state.blocks[a.i].id} ${describe(a.p)}`;sync();render();
  await wait(reduced?120:420);if(token!==autoToken)return;
  if(!act(a.i,a.p)){stopAuto();return;}
  autoInfo=`Tự giải · bước ${k+1}/${route.length}`;sync();
  while(busy){await wait(30);if(token!==autoToken)return;}
  if(state.won||lost)break;
 }
 if(token===autoToken){autoOn=false;autoInfo='';hintAction=null;sync();render();}
}
// Orthographic toy playground seen from high up: ~60° down, turned ~40° so the lane runs
// down-right. The board fills a portrait screen much better than a flat isometric diamond. Board units; z is height.
// ax,ay: screen step of one cell along x (the lane); bx,by: along y; zk: screen pixels per unit of height.
const CAM={ax:60,ay:43,bx:-50,by:52,zk:.66,ox:380,oy:153};
const FONT="'Fredoka','Trebuchet MS',Arial,sans-serif";
function P(x,y,z=0){return {x:CAM.ox+x*CAM.ax+y*CAM.bx,y:CAM.oy+x*CAM.ay+y*CAM.by-z*CAM.zk};}
const isoT=(x,y)=>ctx.transform(CAM.ax,CAM.ay,CAM.bx,CAM.by,x,y);
function path(points,fill,stroke,width=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
function face(x,y,w,h,z=0,fill,stroke,width=1){path([P(x,y,z),P(x+w,y,z),P(x+w,y+h,z),P(x,y+h,z)],fill,stroke,width);}
function top(x,y,w,h,z,fill,stroke,r=.14){ctx.save();const a=P(0,0,z);isoT(a.x,a.y);ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.026;ctx.stroke();}ctx.restore();}
function line(points,color,width=2){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
function text(txt,x,y,color='#fff',size=13,weight='700',outline){ctx.font=`${weight} ${size}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';if(outline){ctx.lineJoin='round';ctx.lineWidth=size*.32;ctx.strokeStyle=outline;ctx.strokeText(txt,x,y);}ctx.fillStyle=color;ctx.fillText(txt,x,y);}
// Vertical faces of an axis-aligned box: the +x side and the +y side are the two the camera sees.
function sides(x,y,w,h,z0,z1,right,front){path([P(x+w,y,z0),P(x+w,y+h,z0),P(x+w,y+h,z1),P(x+w,y,z1)],right);path([P(x,y+h,z0),P(x+w,y+h,z0),P(x+w,y+h,z1),P(x,y+h,z1)],front);}
function box(x,y,w,h,z,color,side,shine){
 face(x+.05,y+.08,w,h,-6,'#2b0f5c18');
 sides(x,y,w,h,0,z,side,side);
 top(x,y,w,h,z,color,shine);line([P(x+.18,y+.06,z+1),P(x+w-.18,y+.06,z+1)],shine,2);
}
// The pin is a traffic bollard: a striped yellow/black post and a black cap.
const BOLLARD_H=40,BOLLARD_R=7.5,BOLLARD_RY=6.5;
function bollard(pin,alpha=1,z=BLOCK_Z+1){const p=P(pin.x+.5,pin.y+.5,z),x=p.x,y=p.y,r=BOLLARD_R,ry=BOLLARD_RY,H=BOLLARD_H;ctx.save();ctx.globalAlpha=alpha;
 // Post stands straight in the slot: just a small contact shadow, no base.
 ctx.fillStyle='#2b0f5c48';ctx.beginPath();ctx.ellipse(x+2,y+1.5,11,7,0,0,Math.PI*2);ctx.fill();
 // Post: six bands, bottom yellow, top black (the cap).
 const band=(h0,h1,fill)=>{ctx.beginPath();ctx.ellipse(x,y-h0,r,ry,0,0,Math.PI);ctx.lineTo(x-r,y-h1);ctx.ellipse(x,y-h1,r,ry,0,Math.PI,0,true);ctx.closePath();ctx.fillStyle=fill;ctx.fill();};
 const cols=['#ffc31f','#22202a','#ffc31f','#22202a','#ffc31f','#22202a'],bh=H/cols.length;
 cols.forEach((c,k)=>band(k*bh,(k+1)*bh+(k<cols.length-1?.4:0),c));
 // Cylinder shading over the bands: highlight left of centre, shade on the right.
 const sg=ctx.createLinearGradient(x-r,0,x+r,0);sg.addColorStop(0,'#00000030');sg.addColorStop(.3,'#ffffff55');sg.addColorStop(.45,'#ffffff10');sg.addColorStop(1,'#00000055');band(0,H,sg);
 // Cap top.
 ctx.fillStyle='#3b3846';ctx.beginPath();ctx.ellipse(x,y-H,r,ry,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#ffffff40';ctx.beginPath();ctx.ellipse(x-2,y-H-1,3.4,1.8,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#14121a';ctx.lineWidth=1.3;ctx.beginPath();ctx.ellipse(x,y-H,r,ry,0,0,Math.PI*2);ctx.moveTo(x-r,y-H);ctx.lineTo(x-r,y);ctx.moveTo(x+r,y-H);ctx.lineTo(x+r,y);ctx.stroke();
 ctx.restore();}
// Union of a polyomino's cells, inset from the outer edge so neighbouring blocks keep a visible gap.
function unionRects(cells,ox,oy,inset){
 const has=(x,y)=>cells.some(c=>c[0]===x&&c[1]===y),r=[],k=1-2*inset;
 for(const [x,y] of cells){
  r.push({x:ox+x+inset,y:oy+y+inset,w:k,h:k});
  if(inset>0){
   if(has(x+1,y))r.push({x:ox+x+1-inset,y:oy+y+inset,w:2*inset,h:k});
   if(has(x,y+1))r.push({x:ox+x+inset,y:oy+y+1-inset,w:k,h:2*inset});
   if(has(x+1,y)&&has(x,y+1)&&has(x+1,y+1))r.push({x:ox+x+1-inset,y:oy+y+1-inset,w:2*inset,h:2*inset});
  }
 }
 return r;
}
const inRects=(rs,x,y)=>rs.some(r=>x>r.x&&x<r.x+r.w&&y>r.y&&y<r.y+r.h);
// Outline pieces of the union: each edge split at every rect boundary and kept where the outside is empty.
function edges(rs){
 const xs=[...new Set(rs.flatMap(r=>[r.x,r.x+r.w]))],ys=[...new Set(rs.flatMap(r=>[r.y,r.y+r.h]))],out=[],e=1e-4;
 const split=(a,b,cuts)=>{const c=[a,...cuts.filter(v=>v>a+e&&v<b-e),b].sort((p,q)=>p-q);return c.slice(1).map((v,i)=>[c[i],v]);};
 for(const r of rs){
  for(const [a,b] of split(r.y,r.y+r.h,ys)){const m=(a+b)/2;if(!inRects(rs,r.x+r.w+e,m))out.push({side:'R',x1:r.x+r.w,y1:a,x2:r.x+r.w,y2:b});if(!inRects(rs,r.x-e,m))out.push({side:'L',x1:r.x,y1:a,x2:r.x,y2:b});}
  for(const [a,b] of split(r.x,r.x+r.w,xs)){const m=(a+b)/2;if(!inRects(rs,m,r.y+r.h+e))out.push({side:'D',x1:a,y1:r.y+r.h,x2:b,y2:r.y+r.h});if(!inRects(rs,m,r.y-e))out.push({side:'U',x1:a,y1:r.y,x2:b,y2:r.y});}
 }
 return out;
}
function rectsPath(rs,z){const a=P(0,0,z);ctx.save();isoT(a.x,a.y);ctx.beginPath();for(const r of rs)ctx.rect(r.x,r.y,r.w,r.h);ctx.restore();}
function localCells(b){return b.cells||E.cellsOf({...b,x:0,y:0});}
// Blocks are drawn in two passes because L/Z/T blocks can interlock: one cell of block X sits in front of block Y while
// another sits behind it, so no whole-block order is right. Pass 1 paints every side wall cut into one-cell pieces, in
// depth order together with fixed skate obstacles. Pass 2 paints all block tops: every block has the same height, so
// a top is never hidden by any wall and covers exactly the walls behind it.
// The character composites last, using invisible scene geometry in its depth buffer to resolve partial overlaps.
const BLOCK_Z=23;
function blockRects(b){return shaped(b)?unionRects(localCells(b),b.x,b.y,.065):[{x:b.x+.065,y:b.y+.065,w:b.w-.13,h:b.h-.13}];}
function cutEdge(e){const v=e.side==='R',a=v?e.y1:e.x1,b=v?e.y2:e.x2,cuts=[a];for(let k=Math.floor(a)+1;k<b-1e-4;k++)cuts.push(k);cuts.push(b);
 return cuts.slice(1).map((t,j)=>v?{...e,y1:cuts[j],y2:t}:{...e,x1:cuts[j],x2:t});}
// Wall pieces with a depth on the same scale as the skater's (a cell at x,y scores about x+y+2).
// Right-facing walls take the darker shade, front walls the mid one; a bright lip runs along the top edge.
function blockWalls(b,i){const c=COLORS[i%COLORS.length],z=BLOCK_Z;
 return edges(blockRects(b)).filter(e=>e.side==='R'||e.side==='D').flatMap(cutEdge)
  .map(e=>({depth:(e.x1+e.x2+e.y1+e.y2)/2+.5,draw:()=>{const col=e.side==='R'?'#bc8a56':'#ddb07a';path([P(e.x1,e.y1,0),P(e.x2,e.y2,0),P(e.x2,e.y2,z),P(e.x1,e.y1,z)],col,col,1);
   for(const h of [4,9,14])line([P(e.x1,e.y1,h),P(e.x2,e.y2,h)],'#8b5c3c50',1);line([P(e.x1,e.y1,z-1),P(e.x2,e.y2,z-1)],c[1],3);}}));}
function blockFloor(b,i,now,plain=false){const cs=localCells(b),poly=shaped(b);
 if(poly){rectsPath(blockRects(b).map(r=>({...r,x:r.x+.06,y:r.y+.1})),-6);ctx.fillStyle='#2b0f5c22';ctx.fill();}
 else face(b.x+.125,b.y+.165,b.w-.13,b.h-.13,-6,'#2b0f5c22');
 if(!plain&&(i===selected||i===hintAction?.i)){
  const pulse=reduced?.8:.6+.4*Math.sin(now/180),col=hintAction?'#ffe26b':'#ffffff';
  ctx.save();ctx.globalAlpha=pulse;
  const rs=poly?unionRects(cs,b.x,b.y,-.05):[{x:b.x-.05,y:b.y-.05,w:b.w+.1,h:b.h+.1}];rectsPath(rs,1);ctx.fillStyle=hintAction?'#ffe26b55':'#ffffff55';ctx.fill();
  for(const e of edges(rs))line([P(e.x1,e.y1,1),P(e.x2,e.y2,1)],col,5);ctx.restore();
 }
}
function block(b,i,pin){const c=COLORS[i%COLORS.length],z=BLOCK_Z,cs=localCells(b),rs=blockRects(b);
 rectsPath(rs,z);ctx.fillStyle=c[0];ctx.fill();
 // Soft sheen from the lit back corner of the block.
 const a=P(b.x,b.y,z),far=P(b.x+(b.w||2),b.y+(b.h||2),z),g=ctx.createLinearGradient(a.x,a.y,far.x,far.y);g.addColorStop(0,'#ffffff55');g.addColorStop(.55,'#ffffff00');
 rectsPath(rs,z);ctx.fillStyle=g;ctx.fill();
 for(const e of edges(rs)){const lit=e.side==='U'||e.side==='L';line([P(e.x1,e.y1,z),P(e.x2,e.y2,z)],lit?c[2]:c[1],lit?2.6:1.6);}
 for(const [lx,ly] of cs){if(cs.some(q=>q[0]===lx-1&&q[1]===ly)&&cs.some(q=>q[0]===lx+1&&q[1]===ly))continue;
  top(b.x+lx+.10,b.y+ly+.10,.18,.20,z+.2,'#344757','#6c7d88',.04);const v=P(b.x+lx+.18,b.y+ly+.18,z+1);ctx.fillStyle='#cbd6d7';ctx.beginPath();ctx.arc(v.x,v.y,1.6,0,Math.PI*2);ctx.fill();}
 if(pin){
  // The slot runs between cell centres along its links; every end stays inset, so the slot is closed.
  const sc=b.slot.cells,segs=b.slot.links.map(([p,q])=>[P(b.x+sc[p][0]+.5,b.y+sc[p][1]+.5,z+1),P(b.x+sc[q][0]+.5,b.y+sc[q][1]+.5,z+1)]);
  for(const sg of segs)line(sg.map(p=>({x:p.x,y:p.y+1.5})),c[2],15);
  for(const sg of segs)line(sg,c[1],13);
  for(const sg of segs)line(sg.map(p=>({x:p.x,y:p.y-1})),'#2b1a4699',8);
 }
}
// Real mesh renderer has its own depth buffer; the board stays in the existing Canvas engine.
let skaterArt;try{skaterArt=new ToySkater();}catch(e){skaterArt=new ToySkater({software:true});}
function skaterOccluders(display,o){
 // Mesh x/y are board cells; one mesh z unit equals 70 board-height units.
 const cx=display.car.x+1,cy=display.car.y+.5,lift=o.z||0,out=[];
 const box=(x,y,w,h,z0,z1)=>{const dx=x+w/2-cx,dy=y+h/2-cy,z=(z0+z1)/2-lift;
  // Keep only geometry that can touch the character's sprite, including its tilted landing pose.
  const sx=60*dx-50*dy,sy=43*dx+52*dy-.66*z,bx=(60*w+50*h)/2+35,by=(43*w+52*h+.66*(z1-z0))/2+35;
  if(sx+bx< -128||sx-bx>128||sy+by< -192||sy-by>64)return;
  out.push({position:[dx,dy,z/70],scale:[w,h,(z1-z0)/70]});};
 for(const b of display.blocks){for(const r of blockRects(b))box(r.x,r.y,r.w,r.h,0,BLOCK_Z);
  const pin=b.pin,px=pin.x+.5-cx,py=pin.y+.5-cy;
  if(Math.abs(60*px-50*py)<160&&Math.abs(43*px+52*py-.66*(BLOCK_Z+1-lift)-BOLLARD_H/2)<240){
   const r=BOLLARD_R/Math.hypot(CAM.ax,CAM.bx),h=BOLLARD_H/(CAM.zk*70);
   out.push({kind:'cylinder',position:[px,py,(BLOCK_Z+1-lift)/70+h/2],scale:[r,r,h/2]});}
 }
 for(const [x,y] of level.walls||[])box(x+.08,y+.08,.84,.84,0,BLOCK_Z);
 return out;
}
function skaterEffects(b,moving,o){
 const cx=b.x+1,cy=b.y+.5;
 if(!o.air){const shadow=P(cx+.04,cy+.05,-2);ctx.fillStyle='#47345730';ctx.beginPath();ctx.ellipse(shadow.x,shadow.y,51,16,.58,0,Math.PI*2);ctx.fill();}
 if(moving){ctx.save();ctx.globalAlpha=.55;for(const dy of [-.23,0,.23])line([P(cx-1.4,cy+dy,12+(o.z||0)),P(cx-.9,cy+dy,12+(o.z||0))],'#fff8e8',3);ctx.restore();}
}
function skater(b,moving,now,o={}){
 const cx=b.x+1,cy=b.y+.5,p=P(cx,cy),pose=o.skate||{...SkateTricks.idle(o.idleTime||0,o.idleWeight||0),boardYaw:riderStance,riderYaw:riderStance},sq=o.squash??1;
 const lift=o.z||0;
 ctx.save();ctx.translate(p.x,p.y-lift*CAM.zk);ctx.rotate(o.tilt||0);ctx.scale(1,sq);ctx.translate(-p.x,-p.y);
 skaterArt.draw(ctx,p,{pose,tuck:o.air?pose.tuck:Math.max(0,1-sq)*2.2,air:o.air,occluders:o.occluders,tilt:o.tilt||0,squash:sq});
 ctx.restore();
}
// Fixed rubber skate obstacle; footprint and height match the puzzle wall cell.
function unit(x,y){const z=BLOCK_Z,x0=x+.08,y0=y+.08,s=.84;
 face(x0+.05,y0+.08,s,s,-6,'#2b0f5c22');
 sides(x0,y0,s,s,0,z,'#9b8ab9','#b4a2cc');
 top(x0,y0,s,s,z,'#c7b8dc','#e7def2',.1);
 top(x0+.12,y0+.12,s-.24,s-.24,z+.3,'#897d9e',null,.06);
 line([P(x0+.23,y0+.22,z+1),P(x0+s-.23,y0+s-.22,z+1)],'#d6cce4',3);}
// ---- Ground-level playground: lawn backdrop and cached court / park furniture.
const layers={lawn:{key:''},park:{key:''}};
function offscreen(layer,key,draw,pad=0){
 key+='|'+pad;if(layer.key===key)return layer.canvas;layer.key=key;layer.canvas??=document.createElement('canvas');layer.canvas.width=canvas.width+pad*2;layer.canvas.height=canvas.height;
 const real=ctx;ctx=layer.canvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,layer.canvas.width,layer.canvas.height);draw(pad);ctx=real;return layer.canvas;}
const rnd=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s);};
function lawn(){
 const W=cssW,H=cssH,g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#b5dca0');g.addColorStop(.5,'#9fce89');g.addColorStop(1,'#b8dca0');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const u=Math.max(scale,.4);
 for(let i=0;i<400;i++){const x=rnd(i*3)*W,y=rnd(i*3+1)*H,s=(2+rnd(i*3+2)*3)*u;line([{x:x-s,y:y+1},{x,y:y-s},{x:x+s,y:y+1}],i%3?'#77ad6840':'#e7efb878',1.3*u);}
}
function parkTree(x,y,s=1){
 const p=P(x,y,-6);ctx.fillStyle='#49734424';ctx.beginPath();ctx.ellipse(p.x+16*s,p.y+9*s,38*s,19*s,0,0,Math.PI*2);ctx.fill();
 line([P(x,y,0),P(x,y,65*s)],'#a67c58',10*s);line([P(x-.02,y,7),P(x-.02,y,62*s)],'#d2a879',3*s);
 for(const [dx,dy,rx,ry,c] of [[5,-67,34,33,'#62a568'],[-16,-73,25,28,'#78b875'],[13,-88,24,24,'#8bc67d'],[-8,-91,21,20,'#a5d58a']]){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(p.x+dx*s,p.y+dy*s,rx*s,ry*s,0,0,Math.PI*2);ctx.fill();}
}
function parkBench(x,y){
 for(const dx of [.15,1.55])for(const dy of [.08,.43])line([P(x+dx,y+dy,0),P(x+dx,y+dy,19)],'#698c7d',5);
 box(x,y,1.8,.55,20,'#efbb7d','#bd8b5b','#ffe0a9');
 for(const dy of [.18,.36])line([P(x+.08,y+dy,21),P(x+1.72,y+dy,21)],'#cc965f',2);
 line([P(x+.1,y+.04,18),P(x+.1,y+.04,45)],'#698c7d',5);line([P(x+1.7,y+.04,18),P(x+1.7,y+.04,45)],'#698c7d',5);
 path([P(x,y,27),P(x+1.8,y,27),P(x+1.8,y,44),P(x,y,44)],'#e9b879','#ffe0a9',2);
}
function playground(lv=level){
 const w=lv.w,h=lv.h,r=lv.row;
 // A continuous path around a shallow concrete court makes its ground level explicit.
 top(-.75,-.75,w+1.5,h+1.5,-5,'#eadbb8',null,.3);
 for(let x=-1;x<w+6;x++)face(x,r-.05,.96,1.1,-4,'#f4e7cc');
 for(let x=-1;x<w+2;x++)line([P(x,h+.13,-4),P(x,h+.65,-4)],'#d3c29f',1.4);
 // Rubber play area, swing frame and slide behind the puzzle court.
 top(-1.9,-3.5,4.1,2.1,-4,'#e8bb9e','#f4d8b7',.45);
 for(const x of [-1.5,.1]){line([P(x,-3.05,0),P(x,-2.7,94),P(x,-2.1,0)],'#61a8aa',6);}
 line([P(-1.5,-2.7,94),P(.1,-2.7,94)],'#ffe09a',8);
 for(const x of [-1.05,-.45])line([P(x,-2.7,91),P(x,-2.7,26)],'#f9f1d4',2.3);
 box(-1.17,-2.83,.86,.35,25,'#ef9c78','#c57762','#ffd7ac');
 top(3,-3.2,2.5,1.8,-4,'#b9d6dd',null,.35);
 for(const y of [-2.8,-2.1])line([P(3.4,y,0),P(3.4,y,65)],'#a49ac7',5);
 for(let z=13;z<65;z+=14)line([P(3.4,-2.8,z),P(3.4,-2.1,z)],'#e4d6eb',3);
 path([P(3.35,-2.88,65),P(3.35,-2.03,65),P(5,-2.03,2),P(5,-2.88,2)],'#ffbd76','#ffe6b5',4);
 parkTree(-2,-.7,.95);parkTree(w-.1,-2.35,1.1);parkTree(w+1.35,h-.15,.85);
 parkBench(.8,h+1.25);
 // Sandpit and ball in the foreground lawn, away from the interactive cells.
 top(3.6,h+1.1,2.2,1.25,-3,'#c99d74','#f6d6a3',.18);top(3.73,h+1.23,1.94,.99,-2,'#f6df9e',null,.12);
 for(let k=0;k<16;k++)face(3.85+rnd(k)*1.6,h+1.33+rnd(k+40)*.7,.05,.05,-1,'#d3b77b');
 const ball=P(3.05,h+1.65,7);ctx.fillStyle='#ee9c81';ctx.beginPath();ctx.arc(ball.x,ball.y,10,0,Math.PI*2);ctx.fill();line([{x:ball.x-7,y:ball.y-5},{x:ball.x+7,y:ball.y+5}],'#fff0cd',2);
 parkTree(.3,h+2.4,.85);parkTree(w+1,h+2,1);
 sides(0,0,w,h,-6,0,'#c9bea8','#d1c6b0');
 // Fine concrete grid, subtly varied rather than a checkerboard.
 face(0,0,w,h,0,'#e7dacf');
 for(let x=0;x<w;x++)for(let y=0;y<h;y++)face(x+.016,y+.016,.968,.968,.2,rnd(x*17+y*23)>.5?'#eee2d7':'#e9ddd3');
 face(0,r+.02,w,.96,1,'#b7dfcc');
 for(let x=1;x<w;x++)line([P(x+.15,r+.3,2),P(x+.4,r+.5,2),P(x+.15,r+.7,2)],'#f5fff3',3.5);
 // Painted court boundary and low grind rails outside the puzzle grid.
 line([P(.04,h-.04,1),P(.04,.04,1),P(w-.04,.04,1)],'#faf2df',3);
 for(const [a,b] of [[[.6,-.08],[w*.48,-.08]],[[-.08,.6],[-.08,h*.5]]]){for(const q of [a,b]){line([P(...q,12),P(...q,41)],'#8d98a0',5);line([P(...q,12),P(...q,41)],'#d9dfe0',2);}
  line([P(...a,42),P(...b,42)],'#d59c3c',8);line([P(...a,44),P(...b,44)],'#ffe181',4);}
 for(const py of [r-.06,r+1.0])line([P(w+.08,py,0),P(w+.08,py,40)],'#85b6a5',4);
}
// The landing shadow stays on the current court.
function skaterShadow(pose){const cx=pose.x+1;if(cx<=0)return;const h=Math.max(0,pose.z),k=Math.max(.45,1-h/260);face(cx-.9*k,level.row+.5-.36*k,1.8*k,.72*k,0,`rgba(43,15,92,${.3*Math.max(0,1-h/240)})`);}
function landDust(x){for(let k=0;k<18;k++){const side=k%2,p=P(x+.1+1.8*Math.random(),level.row+(side?.98:.05),2);parts.push({kind:'dust',x:p.x,y:p.y,vx:(Math.random()-.5)*150,vy:-8-Math.random()*26,life:.6+Math.random()*.25,age:0,size:6+Math.random()*7});}}
function liveScenery(now){
 const w=level.w,r=level.row;
 for(const py of [r-.06,r+1.0]){const t=P(w+.08,py,43),glow=.5+.3*(reduced?1:Math.sin(now/400+py));ctx.fillStyle=`rgba(226,255,173,${glow*.5})`;ctx.beginPath();ctx.arc(t.x,t.y,11,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f2ffd6';ctx.beginPath();ctx.arc(t.x,t.y,5,0,Math.PI*2);ctx.fill();}
 if(state.won)return;
 const s=P(w-.25,r+.5,74),bob=reduced?0:Math.sin(now/350)*3;
 ctx.fillStyle='#498d79';ctx.beginPath();ctx.roundRect(s.x-32,s.y-13+bob+3,64,26,10);ctx.fill();
 const g=ctx.createLinearGradient(0,s.y-13+bob,0,s.y+13+bob);g.addColorStop(0,'#b0e8bd');g.addColorStop(1,'#66b895');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(s.x-32,s.y-13+bob,64,26,10);ctx.fill();
 ctx.strokeStyle='#e6f8dd';ctx.lineWidth=2;ctx.stroke();text('EXIT ➜',s.x,s.y+bob+1,'#fff',13,'700','#2c6d14');
}
// ---- Particles: dust when a block lands, confetti when the skater escapes. Board-space pixels.
let parts=[],lastFrame=0;
function dust(b){const cs=localCells(b);for(const [cx,cy] of cs)for(let k=0;k<3;k++){const p=P(b.x+cx+.2+.6*Math.random(),b.y+cy+.95,2);parts.push({kind:'dust',x:p.x,y:p.y,vx:(Math.random()-.5)*40,vy:-12-Math.random()*14,life:.55,age:0,size:5+Math.random()*5});}}
function confetti(){const p=P(level.w+.8,level.row+.5,30),cols=['#ffd355','#69d8db','#ff7f99','#b4f55e','#c393ff','#ffffff'];
 for(let k=0;k<110;k++){const a=-Math.PI/2+(Math.random()-.5)*2.4,v=320+Math.random()*380;parts.push({kind:'paper',x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:1.8+Math.random(),age:0,size:11+Math.random()*9,rot:Math.random()*6,vr:(Math.random()-.5)*14,color:cols[k%cols.length]});}}
function drawParts(dt){
 parts=parts.filter(p=>(p.age+=dt)<p.life);
 for(const p of parts){const k=p.age/p.life;
  if(p.kind==='dust'){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy*=.92;ctx.fillStyle=`rgba(255,255,255,${.75*(1-k)})`;ctx.beginPath();ctx.arc(p.x,p.y,p.size*(.6+k),0,Math.PI*2);ctx.fill();}
  else{p.vy+=520*dt;p.vx*=.985;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;ctx.save();ctx.globalAlpha=1-Math.max(0,k-.7)/.3;ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.scale(1,Math.abs(Math.cos(p.rot*1.7))+.2);ctx.fillStyle=p.color;ctx.fillRect(-p.size/2,-p.size*.35,p.size,p.size*.7);ctx.restore();}
 }
}
function arrow(a,now){const b=state.blocks[a.i],c=b.pin,pts=[{x:c.x+.5,y:c.y+.5}];for(const d of a.p){const q=pts[pts.length-1];pts.push({x:q.x+V[d][0],y:q.y+V[d][1]});}
 const lift=reduced?0:Math.sin(now/220)*3,sp=pts.map(q=>{const p=P(q.x,q.y,54);return {x:p.x,y:p.y-lift};}),from=sp[sp.length-2],to=sp[sp.length-1],angle=Math.atan2(to.y-from.y,to.x-from.x);
 const head=[{x:to.x-17*Math.cos(angle-.6),y:to.y-17*Math.sin(angle-.6)},to,{x:to.x-17*Math.cos(angle+.6),y:to.y-17*Math.sin(angle+.6)}];
 line(sp,'#a0600f',11);line(head,'#a0600f',11);line(sp,'#ffd355',7);line(head,'#ffd355',7);line(sp.map(p=>({x:p.x,y:p.y-1.5})),'#fff6c8',2);}
// ---- Level 1 tutorial: until the first move, a hand drags the cyan block one cell up its slot.
let tutorialSince=0;
const tutorialOn=()=>levelIndex===0&&!moves&&!state.won&&!lost&&!intro&&!autoOn&&!hintAction&&!drag&&!anim;
// Cartoon pointing hand, fingertip at (0,0). Outline pass first, then the fill, so overlapping parts read as one shape.
function hand(x,y,s,alpha){ctx.save();ctx.translate(x,y);ctx.rotate(-.42);ctx.scale(s,s);ctx.globalAlpha=alpha;
 const shape=()=>{ctx.beginPath();ctx.roundRect(-7,0,14,44,7);ctx.roundRect(5,24,13,24,6.5);ctx.roundRect(15,27,12,22,6);ctx.roundRect(24,31,10,18,5);ctx.roundRect(-9,36,44,30,12);ctx.moveTo(-1.82,40.27);ctx.ellipse(-11,48,12,7,-.7,0,Math.PI*2);};
 ctx.translate(3,5);shape();ctx.fillStyle='#2b0f5c55';ctx.fill();ctx.translate(-3,-5);
 shape();ctx.strokeStyle='#3a1677';ctx.lineWidth=6;ctx.lineJoin='round';ctx.stroke();shape();ctx.fillStyle='#fff';ctx.fill();
 line([{x:-3,y:8},{x:-3,y:20}],'#ffffffcc',3);line([{x:9,y:42},{x:9,y:46}],'#c9bde0',2);line([{x:20,y:44},{x:20,y:48}],'#c9bde0',2);
 ctx.beginPath();ctx.roundRect(-6,64,38,13,4);ctx.fillStyle='#5fd8de';ctx.fill();ctx.strokeStyle='#3a1677';ctx.lineWidth=4;ctx.stroke();ctx.restore();}
// Labels keep a readable on-screen size on phones: k grows as the board shrinks.
const tk=()=>Math.max(1,.75/scale);
function callout(txt,p,dx,dy,bg='#3a1677',fg='#fff'){const k=tk(),q={x:p.x+dx*k,y:p.y+dy*k},fs=17*k;line([p,q],bg,3*k);
 ctx.font=`700 ${fs}px ${FONT}`;const w=ctx.measureText(txt).width+24*k,h=32*k;
 ctx.beginPath();ctx.roundRect(q.x-w/2,q.y-h/2,w,h,h/2);ctx.fillStyle=bg;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2.5*k;ctx.stroke();text(txt,q.x,q.y+.5,fg,fs);}
function tutorial(now){const b=state.blocks[0],c=state.car,T=2600,t=reduced?.5:(now%T)/T,z=BLOCK_Z+2,pulse=.5+.5*Math.sin(now/240),k=tk();
 // 1. Spotlight: dim the whole stage except the car, the cyan block and the cell it slides into.
 const pts=[P(c.x-.1,c.y-.1,0),P(c.x+c.w,c.y+1.1,0),P(b.x-.1,b.y-1.2,0),P(b.x+1.2,b.y-1.2,0),P(b.x+1.2,b.y+b.h+.1,0),P(b.x+.5,b.y+.5,BLOCK_Z+BOLLARD_H+10)];
 const pad=16*k,x0=Math.min(...pts.map(p=>p.x))-pad,x1=Math.max(...pts.map(p=>p.x))+pad,y0=Math.min(...pts.map(p=>p.y))-pad-30*k,y1=Math.max(...pts.map(p=>p.y))+pad;
 const fade=reduced?1:clamp01((now-(tutorialSince||now))/500);
 ctx.save();ctx.globalAlpha=fade;ctx.beginPath();ctx.rect(-3000,-3000,8000,8000);ctx.roundRect(x0,y0,x1-x0,y1-y0,28*k);ctx.fillStyle='rgba(22,6,52,.55)';ctx.fill('evenodd');
 ctx.beginPath();ctx.roundRect(x0,y0,x1-x0,y1-y0,28*k);ctx.strokeStyle=`rgba(255,243,172,${.55+.35*pulse})`;ctx.lineWidth=3*k;ctx.setLineDash([10*k,8*k]);ctx.lineDashOffset=-now/30;ctx.stroke();ctx.restore();
 // 2. The car's route to the exit, and the cell where the cyan block cuts it.
 const lane=c.y+.5,from=P(c.x+c.w,lane,3),to=P(level.w+1.2,lane,3);
 ctx.save();ctx.setLineDash([14,10]);ctx.lineDashOffset=-now/25;line([from,to],'#3a1677',9);line([from,to],'#ffffff',5);ctx.restore();
 const ang=Math.atan2(to.y-from.y,to.x-from.x),head=[{x:to.x-18*Math.cos(ang-.55),y:to.y-18*Math.sin(ang-.55)},to,{x:to.x-18*Math.cos(ang+.55),y:to.y-18*Math.sin(ang+.55)}];line(head,'#3a1677',9);line(head,'#fff',5);
 const bx=P(b.x+.5,lane,BLOCK_Z+4),r=13*k*(1+.08*pulse);
 ctx.beginPath();ctx.arc(bx.x,bx.y,r,0,Math.PI*2);ctx.fillStyle='#ff4d6d';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=3*k;ctx.stroke();
 const d=r*.45;line([{x:bx.x-d,y:bx.y-d},{x:bx.x+d,y:bx.y+d}],'#fff',4*k);line([{x:bx.x+d,y:bx.y-d},{x:bx.x-d,y:bx.y+d}],'#fff',4*k);
 callout('Bị chặn',P(c.x+.6,lane,40),-30,-48,'#ff4d6d');
 // 3. Target: glowing dashed outline one cell up, a big arrow and a label.
 const rs=unionRects(localCells(b),b.x,b.y-1,.04);rectsPath(rs,z);ctx.fillStyle=`rgba(255,247,182,${.22+.18*pulse})`;ctx.fill();
 ctx.save();ctx.setLineDash([8,7]);ctx.lineDashOffset=-now/40;for(const e of edges(rs))line([P(e.x1,e.y1,z),P(e.x2,e.y2,z)],'#fff3ac',4);ctx.restore();
 rectsPath(blockRects(b),BLOCK_Z);ctx.strokeStyle=`rgba(255,255,255,${.5+.5*pulse})`;ctx.lineWidth=4;ctx.stroke();
 arrow({i:0,p:'U'},now);
 callout('Kéo lên đây',P(b.x+.5,b.y-.5,z),34,-46,'#ffd355','#3a1677');
 // 4. Hand: fade in on the block's free cell, press, slide one cell up the slot, release, fade out.
 const fromC={x:b.x+.5,y:b.y+1.5},seg=(a,e)=>clamp01((t-a)/(e-a)),m=easeInOut(seg(.25,.65));
 const at=P(fromC.x,fromC.y-m,z),press=t<.15?0:t<.25?seg(.15,.25):t<.65?1:1-seg(.65,.75),alpha=reduced?1:t<.15?seg(0,.15):t>.8?1-seg(.8,1):1;
 if(press>0){const rr=seg(.15,.5),p0=P(fromC.x,fromC.y,z);ctx.save();ctx.globalAlpha=(1-rr)*.9;ctx.strokeStyle='#fff';ctx.lineWidth=3*k;ctx.beginPath();ctx.ellipse(p0.x,p0.y,(10+26*rr)*k,(7+18*rr)*k,0,0,Math.PI*2);ctx.stroke();ctx.restore();
  ctx.save();ctx.globalAlpha=.6*alpha;ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(at.x,at.y,9*k,6*k,0,0,Math.PI*2);ctx.fill();ctx.restore();}
 hand(at.x,at.y-(t<.15&&!reduced?10*(1-seg(0,.15)):0),(1.15-.12*press)*k,alpha);}
// ---- Drag preview: where the block lands if released now.
// A see-through copy of the block at the target, its footprint on the floor, a bold dashed outline,
// the slot route from where it is now, and small dots on every other spot this drag can reach.
const ghost={canvas:null};
function ghostBlock(b,i,alpha){const T=ctx.getTransform(),g=ghost.canvas??=document.createElement('canvas');
 if(g.width!==canvas.width||g.height!==canvas.height){g.width=canvas.width;g.height=canvas.height;}
 // Paint it opaque off-screen, then fade the whole picture at once so walls and top don't stack their alpha.
 const real=ctx;ctx=g.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,g.width,g.height);ctx.setTransform(T);
 blockWalls(b,i).sort((p,q)=>p.depth-q.depth).forEach(w=>w.draw());block(b,i,true);ctx=real;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=alpha;ctx.drawImage(g,0,0);ctx.restore();}
function dragPreview(now){const o=drag.preview,i=selected,cur=state.blocks[i],b=o.s.blocks[i],c=COLORS[i%COLORS.length],z=BLOCK_Z,cs=localCells(b);
 const pulse=reduced?.85:.7+.3*Math.sin(now/150),dash=reduced?0:-now/35;
 const mid=bb=>({x:bb.x+cs.reduce((s,q)=>s+q[0]+.5,0)/cs.length,y:bb.y+cs.reduce((s,q)=>s+q[1]+.5,0)/cs.length}),m0=mid(cur);
 // Other reachable spots: small dots at the block's centre for each.
 for(const r of drag.options){if(r===o)continue;const p=P(m0.x+r.x-cur.x,m0.y+r.y-cur.y,z+2);
  ctx.fillStyle='#3a167799';ctx.beginPath();ctx.ellipse(p.x,p.y,7,5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffffdd';ctx.beginPath();ctx.ellipse(p.x,p.y,4,3,0,0,Math.PI*2);ctx.fill();}
 // Footprint on the court under the target, in the block's own colour.
 const fs=unionRects(cs,b.x,b.y,.02);rectsPath(fs,1);ctx.fillStyle=c[0]+'99';ctx.fill();
 for(const e of edges(fs))line([P(e.x1,e.y1,1),P(e.x2,e.y2,1)],c[3],3);
 // The block itself, see-through, then its slot pin back on top.
 ghostBlock(b,i,.62);bollard(cur.pin);
 // Bold outline on the top face: dark under-stroke and a moving white dash, plus corner posts down to the floor.
 const rs=unionRects(cs,b.x,b.y,.03),es=edges(rs);
 for(const e of es)line([P(e.x1,e.y1,z),P(e.x2,e.y2,z)],'#3a1677',7);
 ctx.save();ctx.setLineDash([10,8]);ctx.lineDashOffset=dash;ctx.globalAlpha=pulse;for(const e of es)line([P(e.x1,e.y1,z),P(e.x2,e.y2,z)],'#ffffff',4);ctx.restore();
 // Route along the slot from the current spot to the target.
 const pts=[m0];for(const d of o.path){const q=pts[pts.length-1];pts.push({x:q.x+V[d][0],y:q.y+V[d][1]});}
 const sp=pts.map(q=>P(q.x,q.y,z+4));line(sp,'#3a1677',9);ctx.save();ctx.setLineDash([2,10]);ctx.lineDashOffset=dash;line(sp,'#fff',5);ctx.restore();
 const t=sp[sp.length-1];ctx.fillStyle='#3a1677';ctx.beginPath();ctx.arc(t.x,t.y,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(t.x,t.y,5,0,Math.PI*2);ctx.fill();}
function render(now=performance.now()){
 const dpr=Math.min(devicePixelRatio||1,2),dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 const key=`${canvas.width}x${canvas.height}`,pose=intro?introPose(now):null,escape=exitPose(now),rider=pose||escape,cam=rider?rider.cam:{x:0,y:0};
 const board=()=>{ctx.setTransform(dpr,0,0,dpr,0,0);ctx.translate(ox+cam.x*scale,oy+cam.y*scale);ctx.scale(scale,scale);};
 const trickLabel=$('trick-callout'),trickVisible=!!escape?.air;
 trickLabel.hidden=!trickVisible;
 if(trickVisible){trickLabel.dataset.phase='air';trickLabel.querySelector('strong').textContent=escape.trick.name;trickLabel.querySelector('span').textContent='PLAYGROUND TRICK';}
 if(escape?.air&&!anim.exit.jumped){anim.exit.jumped=true;sound('jump');}
 if(pose&&!intro.landed&&pose.landed){intro.landed=true;sound('land');landDust(pose.x);}
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(offscreen(layers.lawn,key,()=>{ctx.setTransform(dpr,0,0,dpr,0,0);lawn();}),0,0);
 // Cache everything the exit camera can reveal, including scenery outside the initial viewport.
 // The final rider centre is w + 2.95; use the same screen margin as exitPose.
 const parkPad=Math.ceil((Math.max(0,ox+P(level.w+2.95,level.row+.5).x*scale-cssW+Math.min(68,cssW*.18))+2)*dpr);
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(offscreen(layers.park,key+'|'+levelIndex+'|'+oy.toFixed(2),pad=>{ctx.setTransform(dpr,0,0,dpr,pad,0);ctx.translate(ox,oy);ctx.scale(scale,scale);playground();},parkPad),cam.x*scale*dpr-parkPad,cam.y*scale*dpr);
 board();
 let display=E.copy(state),moving=false;
 if(anim){const el=now-anim.start;
  const u=anim.blockTime?Math.min(1,el/anim.blockTime):1,bt=u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,pts=anim.pts,f=bt*(pts.length-1),k=Math.max(0,Math.min(pts.length-2,Math.floor(f))),fr=f-k;
  const pos=pts.length>1?{x:pts[k].x+(pts[k+1].x-pts[k].x)*fr,y:pts[k].y+(pts[k+1].y-pts[k].y)*fr}:pts[0];
  display.blocks=state.blocks.map((b,i)=>i===anim.i?{...b,x:pos.x,y:pos.y}:b);
  const c0=anim.blockTime*.75,ct=anim.duration>c0?Math.max(0,Math.min(1,(el-c0)/(anim.duration-c0))):1;display.car.x=anim.old.car.x+(state.car.x-anim.old.car.x)*(1-Math.pow(1-ct,3));moving=ct>0&&ct<1;}
 const carOpts=rider?{z:rider.z,tilt:rider.tilt,squash:rider.squash,air:rider.air,skate:rider.skate}:{};
 if(rider){display.car.x=rider.x;moving=rider.moving;}
 const resting=!rider&&!moving&&!state.won&&!lost&&!$('modal').open;
 idleBlend+=(Number(resting&&!reduced)-idleBlend)*(1-Math.exp(-dt/.22));
 // Quantize the CPU fallback to 15 poses/sec rather than rerasterizing the mesh every frame.
 carOpts.idleTime=skaterArt.gl?now/1000:Math.floor(now/ (1000/15))/15;
 carOpts.idleWeight=resting&&!reduced?Math.round(idleBlend*1000)/1000:0;
 display.blocks.forEach((b,i)=>blockFloor(b,i,now));
 if(pose&&!pose.landed)skaterShadow(pose);
 const drawRider=!state.won||!!anim||!!pose;
 if(drawRider)skaterEffects(display.car,moving,carOpts);
 const walls=display.blocks.flatMap(blockWalls);
 for(const [x,y] of level.walls||[])walls.push({depth:x+y+2,draw:()=>unit(x,y)});
 walls.sort((a,b)=>a.depth-b.depth);for(const w of walls)w.draw();
 display.blocks.map((b,i)=>({b,i})).sort((p,q)=>(p.b.x+p.b.y+p.b.w+p.b.h)-(q.b.x+q.b.y+q.b.w+q.b.h)).forEach(({b,i})=>{const pin=state.blocks[i].pin;block(b,i,pin);bollard(pin);});
 if(drag?.preview)dragPreview(now);
 liveScenery(now);
 if(drawRider)skater(display.car,moving,now,{...carOpts,occluders:skaterOccluders(display,carOpts)});
 if(hintAction)arrow(hintAction,now);
 if(tutorialOn()){if(!tutorialSince)tutorialSince=now;tutorial(now);}else tutorialSince=0;
 drawParts(dt);
}
function frame(now){render(now);requestAnimationFrame(frame);}
// Zoom the camera onto the playground court (left and right corners of the deck to the screen edges) and sit it above the
// tip panel. During exit tricks the camera follows the skater beyond the court's edge.
function layout(){
 // On phones the HUD floats over the canvas: keep the court clear of the top chips and the bottom buttons.
 const cr=canvas.getBoundingClientRect(),over=sel=>{const r=document.querySelector(sel).getBoundingClientRect();return r.height&&r.top<cr.bottom&&r.bottom>cr.top?r:null;},lb=over('.levelbar'),tb=over('.topbar'),ab=over('.actionbar');
 const tip=(ab?cr.bottom-ab.top:0)+Math.max($('stage-tip').offsetHeight,ab?36:0)+16,top=8+Math.max(0,lb?lb.bottom-cr.top:0,tb?tb.bottom-cr.top:0),w=level?.w??7,h=level?.h??7,pad=8;
 const left=P(0,h).x-pad,right=P(w,0).x+pad,y0=P(0,0,14).y-14,y1=P(w,h).y+10;
 scale=Math.min(1.25,cssW/(right-left),Math.max(.2,(cssH-tip-top)/(y1-y0)));
 ox=cssW/2-(left+right)/2*scale;oy=top+(cssH-tip-top-(y1-y0)*scale)*.38-y0*scale;layers.park.key='';}
function resize(){const r=canvas.getBoundingClientRect();cssW=r.width;cssH=r.height;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.max(1,Math.round(cssW*dpr));canvas.height=Math.max(1,Math.round(cssH*dpr));layers.lawn.key='';layout();render();}
function boardPoint(e){const r=canvas.getBoundingClientRect(),sx=(e.clientX-r.left-ox)/scale-CAM.ox,sy=(e.clientY-r.top-oy)/scale-CAM.oy+BLOCK_Z*CAM.zk,{ax,ay,bx,by}=CAM,det=ax*by-bx*ay;return{x:(by*sx-bx*sy)/det,y:(-ay*sx+ax*sy)/det};}
function hit(p){return state.blocks.map((b,i)=>({b,i})).sort((a,b)=>(b.b.x+b.b.y)-(a.b.x+a.b.y)).find(({b})=>E.blockHas(b,Math.floor(p.x),Math.floor(p.y)))?.i??-1;}
canvas.addEventListener('pointerdown',e=>{if(busy||autoOn||state.won||lost||$('modal').open||e.isPrimary===false)return;const p=boardPoint(e),i=hit(p);if(i<0)return;select(i);drag={id:e.pointerId,start:p,preview:null,far:false,options:E.reach(level,state,i)};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});});
// The block follows its slot (around corners too) to the reachable position nearest the pointer.
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const p=boardPoint(e),dx=p.x-drag.start.x,dy=p.y-drag.start.y;if(Math.max(Math.abs(dx),Math.abs(dy))<.3){drag.preview=null;drag.far=false;render();return;}
 drag.far=Math.hypot(dx,dy)>.45;const b=state.blocks[selected],tx=b.x+dx,ty=b.y+dy;let best=null,bd=Math.hypot(dx,dy)-.2;
 for(const o of drag.options){const d=Math.hypot(o.x-tx,o.y-ty)+o.path.length*.01;if(d<bd){bd=d;best=o;}}
 drag.preview=best;render();});
canvas.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;if(d.preview)act(selected,d.preview.path);else if(d.far){toast('Hướng này bị chốt hoặc vật cản chặn lại.');sound('blocked');}render();});
canvas.addEventListener('pointercancel',()=>{drag=null;render();});canvas.addEventListener('lostpointercapture',()=>{drag=null;render();});
canvas.addEventListener('keydown',e=>{if($('modal').open||lost||autoOn)return;if(e.key==='Tab'){e.preventDefault();select((selected+(e.shiftKey?-1:1)+state.blocks.length)%state.blocks.length);return;}const d={ArrowRight:'R',ArrowLeft:'L',ArrowUp:'U',ArrowDown:'D'}[e.key];if(d){e.preventDefault();if(selected<0)select(0);else act(selected,d,1);}});
document.addEventListener('keydown',e=>{if($('modal').open||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key.toLowerCase()==='z'){e.preventDefault();undo();}if(e.key.toLowerCase()==='r'&&!busy)loadLevel(levelIndex);});
document.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>act(selected,b.dataset.dir,1));$('undo').onclick=undo;$('restart').onclick=()=>loadLevel(levelIndex);$('hint').onclick=hint;$('auto').onclick=autoSolve;$('levels').onclick=showLevels;$('help').onclick=help;$('close').onclick=closeModal;
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').setAttribute('aria-pressed',String(soundOn));$('sound').setAttribute('aria-label',soundOn?'Tắt âm thanh':'Bật âm thanh');if(soundOn)sound('toggle');};
new ResizeObserver(resize).observe(canvas);
// Readable inspection helpers for the prototype and its local smoke test.
window.BoltGame={loadLevel:(n,withIntro=false)=>loadLevel(n,withIntro),move:act,undo,autoSolve,stopAuto,getState:()=>({levelIndex,state:E.copy(state),moves,selected,busy,lost}),getExitAnimation:()=>{const p=exitPose(performance.now());return p?{trick:p.trick.id,name:p.trick.name,elapsed:p.el,duration:anim.duration,takeoff:anim.exit.takeoff,air:p.air,progress:p.progress,x:p.x,z:p.z,pose:p.skate}:null;},getCharacterRenderer:()=>skaterArt?.gl&&!skaterArt.lost?'webgl-mesh':'software-mesh',getTransition:()=>{if(!intro)return null;const p=introPose(performance.now());return {type:'landing',elapsed:p.el,duration:intro.end,landing:IT.land,x:p.x,z:p.z,air:p.air,camera:p.cam,pose:p.skate};},scale:()=>scale,screenPoint:(i)=>{const b=state.blocks[i],p=shaped(b)?P(b.pin.x+.5,b.pin.y+.5,23):P(b.x+b.w/2,b.y+b.h/2,23),r=canvas.getBoundingClientRect();return {x:r.left+ox+p.x*scale,y:r.top+oy+p.y*scale};}};
loadLevel(Math.max(0,Math.min(TOTAL-1,last)),true);resize();requestAnimationFrame(frame);
document.fonts?.ready.then(()=>render());
})();
