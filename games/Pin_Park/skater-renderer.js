/* Original toy skater mesh. WebGL provides real normals and depth, then composites into the Canvas board. */
(()=>{'use strict';
const W=256,H=256,ANCHOR={x:128,y:192};
const C={skin:'#f4bc8d',cheek:'#f29a84',cream:'#fff1d3',teal:'#247e87',coral:'#f07862',helmet:'#ed745f',ink:'#25384a',wood:'#cd995e',gold:'#f5c16b',white:'#fffaf0',metal:'#acbbc2'};
const vadd=(a,b)=>a.map((n,i)=>n+b[i]),sub=(a,b)=>a.map((n,i)=>n-b[i]),mul=(a,k)=>a.map(n=>n*k),len=a=>Math.hypot(...a),norm=a=>mul(a,1/(len(a)||1));
const I=[1,0,0,0,1,0,0,0,1];
const mv=(m,v)=>[m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];
const mm=(a,b)=>[...mv(a,b.slice(0,3)),...mv(a,b.slice(3,6)),...mv(a,b.slice(6,9))];
const axisRotation=(v,a)=>{const [x,y,z]=v,c=Math.cos(a),s=Math.sin(a),t=1-c;return[t*x*x+c,t*x*y+s*z,t*x*z-s*y,t*x*y-s*z,t*y*y+c,t*y*z+s*x,t*x*z+s*y,t*y*z-s*x,t*z*z+c];};
const rz=a=>{const c=Math.cos(a),s=Math.sin(a);return[c,s,0,-s,c,0,0,0,1];};
const rx=a=>{const c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,c,s,0,-s,c];};
const ry=a=>{const c=Math.cos(a),s=Math.sin(a);return[c,0,-s,0,1,0,s,0,c];};
const diag=v=>[v[0],0,0,0,v[1],0,0,0,v[2]];
function sphere(half=false){const p=[],n=[],idx=[],rows=half?9:16,cols=24;
 for(let i=0;i<=rows;i++){const a=i/rows*Math.PI*(half?.5:1);for(let j=0;j<=cols;j++){const b=j/cols*Math.PI*2,q=[Math.sin(a)*Math.cos(b),Math.sin(a)*Math.sin(b),Math.cos(a)];p.push(...q);n.push(...q);}}
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;idx.push(a,b,a+1,a+1,b,b+1);}return{p,n,idx};}
function roundedBox(w,h,d,r){const p=[],n=[],idx=[],size=[w/2,h/2,d/2],core=size.map(v=>Math.max(0,v-r)),N=8;
 for(let face=0;face<6;face++){const axis=Math.floor(face/2),sign=face%2?1:-1,u=(axis+1)%3,v=(axis+2)%3,base=p.length/3;
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const q=[0,0,0];q[axis]=size[axis]*sign;q[u]=(i/N*2-1)*size[u];q[v]=(j/N*2-1)*size[v];const c=q.map((a,k)=>Math.max(-core[k],Math.min(core[k],a))),nn=norm(sub(q,c));p.push(...vadd(c,mul(nn,r)));n.push(...nn);}
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const a=base+i*(N+1)+j,b=a+N+1;idx.push(a,b,a+1,a+1,b,b+1);}}
 return{p,n,idx};}
function cylinder(){const p=[],n=[],idx=[],N=24;
 for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,c=Math.cos(a),s=Math.sin(a);for(const z of [-1,1]){p.push(c,s,z);n.push(c,s,0);}}
 for(let i=0;i<N;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
 for(const sign of [-1,1]){const base=p.length/3;p.push(0,0,sign);n.push(0,0,sign);for(let i=0;i<=N;i++){const a=i/N*Math.PI*2;p.push(Math.cos(a),Math.sin(a),sign);n.push(0,0,sign);}for(let i=1;i<=N;i++)idx.push(base,base+i,base+i+1);}
 return{p,n,idx};}
function occluderBox(){const p=[],n=[],idx=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){const base=p.length/3;
  for(const [u,v] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){const q=[0,0,0],normal=[0,0,0];q[axis]=sign*.5;q[(axis+1)%3]=u;q[(axis+2)%3]=v;normal[axis]=sign;p.push(...q);n.push(...normal);}
  idx.push(base,base+1,base+2,base,base+2,base+3);}
 return{p,n,idx};}
class ToySkater{
 constructor({software=false}={}){
  this.canvas=document.createElement('canvas');this.canvas.width=W;this.canvas.height=H;
  const gl=this.gl=software?null:this.canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:true});this.meshes=new Map();
  if(!gl){this.soft=this.canvas.getContext('2d');this.upload('sphere',sphere());this.upload('helmet',sphere(true));this.upload('cylinder',cylinder());this.upload('occluder',occluderBox());return;}
  const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=this.program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`attribute vec3 aPosition;attribute vec3 aNormal;uniform mat3 uModel;uniform mat3 uNormal;uniform vec3 uPosition;uniform mat2 uScreen;varying vec3 vNormal;varying vec3 vPosition;
   void main(){vec3 p=uModel*aPosition+uPosition;vNormal=normalize(uNormal*aNormal);vPosition=p;
   float sx=60.0*p.x-50.0*p.y;float sy=43.0*p.x+52.0*p.y-46.2*p.z;float depth=.438*p.x+.526*p.y+p.z;
   vec2 screen=uScreen*vec2(sx,sy);gl_Position=vec4(screen.x/128.0,(-64.0-screen.y)/128.0,-depth/8.0,1.0);}`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`precision mediump float;uniform vec3 uColor;uniform float uGloss;varying vec3 vNormal;varying vec3 vPosition;
   void main(){vec3 n=normalize(vNormal),l=normalize(vec3(-.65,-.45,1.5)),view=normalize(vec3(.438,.526,1.0));
   float diffuse=max(0.0,dot(n,l));float hemi=.78+.11*n.z;float spec=pow(max(0.0,dot(n,normalize(l+view))),32.0)*uGloss;
   vec3 color=uColor*(hemi+.27*diffuse)+vec3(spec);gl_FragColor=vec4(color,1.0);}`));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
  this.attr={p:gl.getAttribLocation(program,'aPosition'),n:gl.getAttribLocation(program,'aNormal')};
  this.uni={};for(const k of ['Model','Normal','Position','Color','Gloss','Screen'])this.uni[k]=gl.getUniformLocation(program,'u'+k);
  this.upload('sphere',sphere());this.upload('helmet',sphere(true));this.upload('cylinder',cylinder());this.upload('occluder',occluderBox());
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;});
  this.canvas.addEventListener('webglcontextrestored',()=>{this.lost=true;});
 }
 upload(key,mesh){const gl=this.gl,buf=(target,data)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;};
  const m=gl?{p:buf(gl.ARRAY_BUFFER,new Float32Array(mesh.p)),n:buf(gl.ARRAY_BUFFER,new Float32Array(mesh.n)),i:buf(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(mesh.idx)),count:mesh.idx.length,raw:mesh}:{raw:mesh};this.meshes.set(key,m);return m;}
 mesh(key){if(this.meshes.has(key))return this.meshes.get(key);const dims=key.split(':')[1].split(',').map(Number);return this.upload(key,roundedBox(...dims));}
 paint(key,pos,scale,color,R=I,gloss=.035){const gl=this.gl,m=this.mesh(key);if(!gl){this.paintSoftware(m.raw,pos,scale,color,R);return;}gl.bindBuffer(gl.ARRAY_BUFFER,m.p);gl.enableVertexAttribArray(this.attr.p);gl.vertexAttribPointer(this.attr.p,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,m.n);gl.enableVertexAttribArray(this.attr.n);gl.vertexAttribPointer(this.attr.n,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);
  gl.uniformMatrix3fv(this.uni.Model,false,mm(R,diag(scale)));gl.uniformMatrix3fv(this.uni.Normal,false,mm(R,diag(scale.map(s=>1/s))));gl.uniform3fv(this.uni.Position,pos);
  gl.uniform3fv(this.uni.Color,color.slice(1).match(/../g).map(s=>parseInt(s,16)/255));gl.uniform1f(this.uni.Gloss,gloss);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);}
 paintSoftware(mesh,pos,scale,color,R){
  const M=mm(R,diag(scale)),N=mm(R,diag(scale.map(s=>1/s))),points=[],normals=[],light=norm([-.65,-.45,1.5]),rgb=color.slice(1).match(/../g).map(s=>parseInt(s,16));
  const screen=this.screen||[1,0,0,1];
  for(let i=0;i<mesh.p.length;i+=3){const q=vadd(mv(M,mesh.p.slice(i,i+3)),pos),sx=60*q[0]-50*q[1],sy=43*q[0]+52*q[1]-46.2*q[2];points.push({x:128+screen[0]*sx+screen[2]*sy,y:192+screen[1]*sx+screen[3]*sy,d:.438*q[0]+.526*q[1]+q[2]});normals.push(norm(mv(N,mesh.n.slice(i,i+3))));}
  for(let i=0;i<mesh.idx.length;i+=3){const ids=mesh.idx.slice(i,i+3),ns=norm(ids.map(k=>normals[k]).reduce((a,n)=>vadd(a,n),[0,0,0]));if(ns[0]*.438+ns[1]*.526+ns[2]<=0)continue;
   const ps=ids.map(k=>points[k]),sh=ids.map(i=>.78+.11*normals[i][2]+.27*Math.max(0,normals[i].reduce((a,n,k)=>a+n*light[k],0)));this.triangles.push({ps,sh,rgb,depthOnly:!!this.depthOnly});}
 }
 render(pose,tuck,air,occluders=[],{tilt=0,squash=1}={}){
  if(this.lost&&this.gl){this.gl=null;this.canvas=document.createElement('canvas');this.canvas.width=W;this.canvas.height=H;this.soft=this.canvas.getContext('2d');this.lastPose='';}
  const key=[pose.boardRoll,pose.boardYaw,pose.riderYaw,pose.boardPitch,pose.feetLift,pose.idleSway,pose.idleBreath,pose.idleArms,pose.idleLook,tuck,air,tilt,squash,JSON.stringify(occluders)].join('|');if(key===this.lastPose)return this.canvas;this.lastPose=key;
  const gl=this.gl;if(gl){gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);}else{this.soft.clearRect(0,0,W,H);this.triangles=[];}
  // Invisible scene geometry writes depth before the character. Canvas keeps all block colours and artwork.
  const c=Math.cos(tilt),s=Math.sin(tilt);this.screen=[c,-s/squash,s,c/squash];this.depthOnly=true;
  if(gl){gl.uniformMatrix2fv(this.uni.Screen,false,this.screen);gl.colorMask(false,false,false,false);}
  for(const o of occluders)this.paint(o.kind==='cylinder'?'cylinder':'occluder',o.position,o.scale,'#000000');
  this.depthOnly=false;this.screen=[1,0,0,1];
  if(gl){gl.colorMask(true,true,true,true);gl.uniformMatrix2fv(this.uni.Screen,false,this.screen);}
  const R=rz(pose.riderYaw),B=mm(rz(pose.boardYaw),mm(ry(-pose.boardPitch),rx(pose.boardRoll)));
  const sway=pose.idleSway||0,arm=pose.idleArms||0;
  const body=(p)=>mv(R,[p[0]+sway*Math.max(0,p[2]-.38),p[1],p[2]]),board=p=>vadd(mv(B,sub(p,[0,0,.18])),[0,0,.18]);
  const ell=(pos,scale,col,group=R)=>this.paint('sphere',group===B?board(pos):body(pos),scale,col,group);
  const box=(pos,dims,r,col,group=R,rotation=I)=>this.paint('box:'+dims.concat(r).join(','),group===B?board(pos):body(pos),[1,1,1],col,mm(group,rotation));
  const bone=(a,b,r,col)=>{const delta=sub(b,a),z=norm(delta),x=norm(Math.abs(z[2])>.99?[1,0,0]:[-z[1],z[0],0]),y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]],rot=mm(R,[...x,...y,...z]);
   this.paint('cylinder',body(mul(vadd(a,b),.5)),[r,r,len(delta)/2],col,rot);ell(a,[r,r,r],col);ell(b,[r,r,r],col);};
  // Rounded maple deck, inset grip tape and four cylindrical polyurethane wheels.
  box([0,0,.16],[1.80,.51,.095],.045,C.wood,B);box([0,0,.211],[1.68,.46,.016],.007,C.ink,B);
  for(const x of [-.56,.56]){
   box([x,0,.10],[.11,.60,.055],.02,C.metal,B);
   for(const y of [-.30,.30]){this.paint('cylinder',board([x,y,.075]),[.086,.086,.054],C.gold,mm(B,rx(Math.PI/2)),.04);this.paint('cylinder',board([x,y+Math.sign(y)*.056,.075]),[.032,.032,.003],C.metal,mm(B,rx(Math.PI/2)));}
   for(const y of [-.13,.13])ell([x,y,.224],[.018,.018,.009],C.metal,B);
  }
  // Connected, slightly bent legs: feet are flat on the deck, hips above both feet.
  const crouch=Math.min(1,tuck+(pose.idleBreath||0)),lift=air?pose.feetLift*1.6:0,hipZ=.94-.13*crouch,torsoZ=1.22-.16*crouch;
  for(const side of [-1,1]){
   const foot=[side*.53,.015,.29+lift],knee=[side*.39,.14+.12*crouch,.63+.20*crouch],hip=[side*.14,0,hipZ];
   bone(hip,knee,.13,C.teal);bone(knee,foot,.091,C.skin);
   ell([knee[0],knee[1]+.075,knee[2]],[.12,.07,.105],C.ink);
   box([foot[0]+.025,foot[1]+.035,foot[2]-.025],[.37,.245,.145],.065,C.white);
   box([foot[0]+.025,foot[1]+.035,foot[2]-.095],[.38,.25,.035],.016,'#e2dbca');
   box([foot[0]-.02,foot[1]+.153,foot[2]-.015],[.15,.015,.05],.007,C.coral);
  }
  ell([0,0,hipZ+.02],[.27,.23,.19],C.teal);
  // A broad soft shirt with an actual torso volume instead of a stroke between hip and neck.
  box([0,.025,torsoZ],[.53,.40,.49],.12,C.cream);
  const shoulderZ=torsoZ+.13;
  for(const side of [-1,1]){
   const shoulder=[side*.25,.025,shoulderZ],elbow=[side*(.45+.08*crouch),side*.14+arm*.35,shoulderZ-.17+.07*crouch+side*arm*.3],hand=[side*(.67+.04*crouch),side*.22+.08+arm,shoulderZ-.19+.19*crouch+side*arm];
   bone(shoulder,vadd(shoulder,mul(sub(elbow,shoulder),.55)),.115,C.cream);bone(vadd(shoulder,mul(sub(elbow,shoulder),.47)),elbow,.080,C.skin);bone(elbow,hand,.073,C.skin);
   ell([elbow[0],elbow[1]+.04,elbow[2]],[.09,.08,.09],C.ink);ell(hand,[.082,.073,.088],C.skin);
  }
  // Chibi head with a readable face, coral safety helmet, chin straps and soft highlights.
  const hz=torsoZ+.51,head=[.055,.035,hz],faceAngle=.65+(pose.idleLook||0),F=[Math.cos(faceAngle),Math.sin(faceAngle),0],S=[-F[1],F[0],0];
  const headTilt=axisRotation(S,-.48),headR=mm(R,headTilt);
  const headPoint=q=>vadd(head,mv(headTilt,q));
  const face=(forward,side,z)=>headPoint(vadd(mul(F,forward),vadd(mul(S,side),[0,0,z])));
  const headEll=(offset,scale,col)=>this.paint('sphere',body(headPoint(offset)),scale,col,headR);
  ell([.025,.025,torsoZ+.30],[.10,.10,.13],C.skin);ell(head,[.275,.265,.30],C.skin);
  for(const sign of [-1,1]){ell(face(0,sign*.255,0),[.065,.06,.09],C.skin);ell(face(.208,sign*.112,.055),[.037,.037,.052],C.ink);ell(face(.232,sign*.112-.005,.075),[.012,.012,.014],C.white);ell(face(.205,sign*.166,-.057),[.044,.044,.027],C.cheek);}
  ell(face(.278,0,-.009),[.063,.061,.056],'#f6c69c');
  // Tiny smile, with endpoints fixed to the front of the head rather than painted through it.
  bone(face(.252,-.040,-.115),face(.262,0,-.127),.011,'#a56150');bone(face(.262,0,-.127),face(.252,.040,-.115),.011,'#a56150');
  this.paint('helmet',body(headPoint([0,0,.14])),[.318,.306,.27],C.helmet,headR,.11);
  headEll([0,0,.14],[.317,.306,.021],'#c85850');
  this.paint('box:.19,.45,.046,.02',body(face(.253,0,.14)),[1,1,1],C.coral,mm(headR,rz(faceAngle)));
  for(const side of [-1,1]){
   bone(face(-.02,side*.256,.14),face(.10,side*.17,-.22),.017,C.ink);
   this.paint('sphere',body(face(-.055,side*.065,.412)),[.047,.018,.007],'#ad514b',headR);
  }
  if(!gl){
   // CPU depth buffer uses the same geometry on browsers without WebGL. No painter-order seams.
   const image=this.soft.createImageData(W,H),pixels=image.data,depths=this.depths??=new Float32Array(W*H);depths.fill(-Infinity);
   for(const {ps:[a,b,c],sh,rgb,depthOnly} of this.triangles){const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(det)<1e-8)continue;
    const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(W-1,Math.ceil(Math.max(a.x,b.x,c.x))),y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(H-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=x+.5,py=y+.5,u=((b.y-c.y)*(px-c.x)+(c.x-b.x)*(py-c.y))/det,v=((c.y-a.y)*(px-c.x)+(a.x-c.x)*(py-c.y))/det,w=1-u-v;if(u<0||v<0||w<0)continue;
     const d=u*a.d+v*b.d+w*c.d,i=y*W+x;if(d<depths[i])continue;depths[i]=d;if(depthOnly)continue;const light=u*sh[0]+v*sh[1]+w*sh[2],j=i*4;pixels[j]=Math.min(255,rgb[0]*light);pixels[j+1]=Math.min(255,rgb[1]*light);pixels[j+2]=Math.min(255,rgb[2]*light);pixels[j+3]=255;}}
   this.soft.putImageData(image,0,0);
  }
  return this.canvas;
 }
 draw(ctx,p,options){const image=this.render(options.pose,options.tuck,options.air,options.occluders,options);if(!image)return false;ctx.drawImage(image,p.x-ANCHOR.x,p.y-ANCHOR.y,W,H);return true;}
}
window.ToySkater=ToySkater;
})();
