import {hash,noise} from './sea.js';
import {CELL,EDGE} from './terrain.js';
import {SIZE} from './field.js';
const cache=new WeakMap(), {sin,cos,PI}=Math, mid=x=>(x+.5)*CELL;
const clamp=x=>Math.max(0,Math.min(1,x));
function halo(c,x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function line(c,col,w,...p){
 c.beginPath();c.moveTo(p[0],p[1]);
 for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
 c.lineWidth=w;c.strokeStyle=col;c.stroke();
}
function prepare(b){
 if(cache.has(b))return cache.get(b);
 const graves=[],posts=[],corners=[],seed=b.cemetery.seed;
 b.tiles.forEach((v,i)=>{
  const x=i%SIZE,y=Math.floor(i/SIZE);
  if(v==='grave'&&!b.cemetery.props.some(([a,d])=>a===x&&d===y))graves.push([mid(x),mid(y)]);
 });
 for(const {cells} of b.cemetery.fences){
  posts.push(cells[0].map(mid),cells[cells.length-1].map(mid));
  for(let i=1;i<cells.length-1;i++){
   const [x,y]=cells[i],[a,d]=cells[i-1],[e,f]=cells[i+1];
   if(a!==e&&d!==f)corners.push([mid(x),mid(y),a+e-2*x,d+f-2*y]);
  }
 }
 const mist=Array.from({length:6},(_,i)=>vapor(seed+911*i,i>0));
 const data={graves,posts,corners,mist};cache.set(b,data);return data;
}

function vapor(seed,bank){
 const tile=document.createElement('canvas'),n=bank?128:288;
 tile.width=tile.height=n;
 const ctx=tile.getContext('2d'),pixels=ctx.createImageData(n,n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i/n,y=j/n,o=(j*n+i)*4;
  const u=x+.16*(noise(x*4,y*4,seed+7)-.5);
  const v=y+.16*(noise(x*4,y*4,seed+9)-.5);
  let d=0;
  for(let k=bank?3:6,a=.53;k<=96;k*=2,a*=.51)d+=a*noise(u*k,v*k,seed+k);
  const falloff=clamp((.49-Math.hypot(u-.5,v-.5))/.34);
  const alpha=bank?falloff*falloff*(3-2*falloff)*(.16+.63*clamp((d-.21)*1.8)):.087+.20*d*d;
  pixels.data[o]=202;pixels.data[o+1]=222;pixels.data[o+2]=234;
  pixels.data[o+3]=255*alpha;
 }
 ctx.putImageData(pixels,0,0);return tile;
}
function drawMist(c,b){
 const {mist}=prepare(b),t=b.time,seed=b.cemetery.seed;
 c.save();c.imageSmoothingEnabled=true;
 c.drawImage(mist[0],-150+122*sin(t*.059),-130+99*cos(t*.051),900,860);
 for(let i=0;i<5;i++){
  const angle=i*2.4+hash(seed,1,19)*6.28;
  const r=i===0?24:224;
  const x=300+r*cos(angle)+67*sin(t*.106+i*3);
  const y=300+r*sin(angle)+50*cos(t*.126+i*2);
  c.save();c.translate(x,y);c.rotate(.46*sin(angle+t*.08));
  c.globalAlpha=.81+.16*sin(t*.34+i*3);
  const w=314+56*cos(i+t*.19),h=208+36*sin(i+t*.17);
  c.drawImage(mist[i+1],-w/2,-h/2,w,h);c.restore();
 }
 c.restore();
}

function fog(c,b){
 if(!b.fireflies.length){drawMist(c,b);return}
 const data=prepare(b),size=CELL*SIZE;
 if(!data.overlay){
  const layer=document.createElement('canvas');
  layer.width=layer.height=size;
  data.overlay=layer;
 }
 const g=data.overlay.getContext('2d');
 g.clearRect(0,0,size,size);
 drawMist(g,b);
 g.save();g.globalCompositeOperation='destination-out';
 for(const fly of b.fireflies){
  const x=fly.cx*CELL,y=fly.cy*CELL,r=fly.reach*CELL;
  const mask=g.createRadialGradient(x,y,0,x,y,r);
  mask.addColorStop(0,'#000');mask.addColorStop(.78,'#000');
  mask.addColorStop(.89,'#0008');mask.addColorStop(1,'#0000');
  g.fillStyle=mask;g.fillRect(x-r,y-r,2*r,2*r);
 }
 g.restore();
 c.imageSmoothingEnabled=true;c.drawImage(data.overlay,0,0);
}
function cornerWeb(c,x,y,a,b,seed){
 const r=j=>hash(seed,j,357),w=Math.abs(a),h=Math.abs(b);
 c.save();c.translate(x,y);c.scale(Math.sign(a),Math.sign(b));
 const u=w*(.12+.19*r(2)),v=h*(.14+.15*r(3));
 const n=3+Math.floor(r(5)*4),tips=[[0,0],[w,0]];
 for(let j=1;j<n;j++){
  const f=(j-.25+r(8+j)*.5)/n,s=1-(.18+.52*r(6))*f*(1-f);
  tips.push([w*(1-f)*s,h*f*s]);
 }
 tips.push([0,h]);
 c.lineCap='round';
 for(const [i,[tx,ty]] of tips.entries()){
  line(c,'#e4f2ffd4',.81,u,v,tx,ty);
  const [ex,ey]=tips[(i+1)%tips.length];
  const count=w+h>28?5:3;
  for(let j=1;j<=count;j++){
   if(j<count&&r(100*i+j)<.16)continue;
   const t=j/count;
   const px=u+(tx-u)*t,py=v+(ty-v)*t,qx=u+(ex-u)*t,qy=v+(ey-v)*t;
   const f=j===count&&i>0&&i<tips.length-1?1:.67+.22*r(i+j);
   c.strokeStyle=j===count?'#e6f3ffde':'#cee3f6ac';c.lineWidth=.76;
   c.beginPath();c.moveTo(px,py);
   c.quadraticCurveTo(u+((px+qx)*.5-u)*f,v+((py+qy)*.5-v)*f,qx,qy);c.stroke();
   if(r(i*13+j)>.82){c.fillStyle='#f6ffff';c.fillRect(px-.51,py-.51,1,1)}
  }
 }
 c.restore();
}
function lace(c,w,h,seed,style){
 const r=j=>hash(seed,j,379),s=.55+.3*r(8);
 function strand(a,b,bow=0,alpha=.76){
  c.beginPath();c.moveTo(...a);
  c.quadraticCurveTo((a[0]+b[0])/2,(a[1]+b[1])/2+bow,...b);
  c.strokeStyle='rgba(219,236,250,'+alpha+')';c.lineWidth=alpha>.69?.94:.76;c.stroke();
 }
 function dew([x,y]){
  c.fillStyle='#efffffed';c.beginPath();c.arc(x,y,.56,0,PI*2);c.fill();
 }
 if(style===0||style===3){
  const cx=w*(.39+.21*r(3)),cy=h*.47,n=style===3?9:13;
  const tips=[];
  for(let i=0;i<n;i++){
   const a=i*PI*2/n+.13*r(i),l=.78+.24*r(i+30);
   tips.push([cx+cos(a)*w*.42*l,cy+sin(a)*h*.68*l]);
  }
  for(const [x,y] of [[0,0],[0,h],[w,0],[w,h]]){
   const near=tips.reduce((a,b)=>Math.hypot(x-a[0],y-a[1])<Math.hypot(x-b[0],y-b[1])?a:b);
   strand([x,y],near,.6);
  }
  for(let i=0;i<n;i++){
   const a=tips[i],b=tips[(i+1)%n];
   strand([cx,cy],a);
   const count=w>22?6:4;
   for(let j=1;j<=count;j++){
    if(style===3&&i<3&&j>1&&j<count)continue;
    const p=([x,y])=>[cx+(x-cx)*j/count,cy+(y-cy)*j/count];
    strand(p(a),p(b),.45,.66);
    if(r(j*52+i)>.91)dew(p(a));
   }
  }
 }else{
  const rows=style===1?5:3,cols=4+Math.floor(w/7);
  let prev;
  for(let i=0;i<rows;i++){
   const row=[];
   for(let j=0;j<=cols;j++){
    const f=j/cols,k=i/(rows-1);
    const xy=[w*f,h*(k*(1-f)+f*(style===1?k*.69+.21:1-k*.68)+sin(f*PI)*(s-.44*k)+.08*r(31*i+j))];
    row.push(xy);
    if(j)strand(row[j-1],xy,.38);
    if(prev&&r(50*i+j)>.16)strand(prev[j],xy,.2,.59);
    if(j&&prev&&r(14*i+j)>.5)strand(prev[j-1],xy,.6,.52);
    if(r(i*21+j)>.83)dew(xy);
   }
   prev=row;
  }
 }
}
export function web(c,x,y,a,b,seed){
 const r=hash(seed,12,911);
 c.save();c.translate(x,y);c.scale(Math.sign(a),Math.sign(b));
 const w=Math.abs(a),h=Math.abs(b);
 if(r>.65){cornerWeb(c,0,0,w,h,seed);c.restore();return;}
 if(r<.21){
  c.translate(w,0);c.rotate(Math.atan2(h,-w));c.translate(0,-2);
  lace(c,Math.hypot(w,h),4,seed,2);
 }else lace(c,w*.81,h*.73,seed,r<.36?1:r<.53?0:3);
 c.restore();
}
export function webs(c,b){
 const data=prepare(b);
 if(!data.silk){
  const layer=document.createElement('canvas');layer.width=layer.height=1200;
  const m=layer.getContext('2d');m.scale(2,2);
  const roads=new Set(b.lines.flat().map(([x,y])=>y*SIZE+x));
  const nodes=[];
  b.tiles.forEach((tile,i)=>{
   if(['grave','rail','bramble'].includes(tile))nodes.push({i,x:mid(i%SIZE),y:mid(Math.floor(i/SIZE)),tile});
  });
  const pairs=[];
  for(const a of nodes)for(const z of nodes){
   if(a.i>=z.i||a.tile==='rail'&&z.tile==='rail')continue;
   const dx=z.x-a.x,dy=z.y-a.y,d=Math.hypot(dx,dy);
   if(d>68)continue;
   let ok=true;
   for(let y=Math.min(a.y,z.y);y<=Math.max(a.y,z.y);y+=CELL)
    for(let x=Math.min(a.x,z.x);x<=Math.max(a.x,z.x);x+=CELL){
     const i=Math.floor(y/CELL)*SIZE+Math.floor(x/CELL);
     if(roads.has(i)||(i!==a.i&&i!==z.i&&b.tiles[i]))ok=false;
    }
   if(ok)pairs.push({a,z,d,angle:Math.atan2(dy,dx),score:hash(a.i,z.i,b.cemetery.seed)});
  }
  const used=new Set();
  let n=0;
  for(const {a,z,d,angle,score} of pairs.sort((a,b)=>a.score-b.score)){
   if(used.has(a.i)||used.has(z.i))continue;
   const radius=o=>o.tile==='rail'?2:o.tile==='bramble'?8:5;
   const h=(a.tile==='rail'||z.tile==='rail'?5:8)+score*4;
   m.save();m.translate(a.x,a.y);m.rotate(angle);m.translate(radius(a),-h/2);
   lace(m,d-radius(a)-radius(z),h,a.i+z.i,n%4);m.restore();
   used.add(a.i);used.add(z.i);if(++n===7)break;
  }
  for(const [index,[x,y,a,d]] of data.corners.entries()){
   const k=hash(x,y,38);
   if(index%2===0){
    cornerWeb(m,x+2*a,y+2*d,a*(18+10*k),d*(14+13*hash(x,y,42)),x*5+y);
    continue;
   }
   const u=a*(13+15*k),v=d*(12+15*hash(x,y,42));
   m.save();m.translate(x+u,y);m.rotate(Math.atan2(v,-u));m.translate(0,-2);
   lace(m,Math.hypot(u,v),4+5*k,x+y,k<.45?1:2);m.restore();
  }
  data.silk=layer;
 }
 c.drawImage(data.silk,0,0,600,600);
}
const paths=new Map();
function shape(c,col,d,stroke,w=.48){
 if(!paths.has(d))paths.set(d,new Path2D(d));
 const p=paths.get(d);c.fillStyle=col;c.fill(p);
 if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
}
function spirit(c,t,p,i){
 if(i===0){c.translate(7*sin(t*1.8),-52*p);soul(c,t);return}
 c.translate(4*cos(t*2),-12-21*p+3*sin(t*3));
 const f=clamp((p-.36)*2.6);
 halo(c,0,0,18,'#beadff99');
 c.save();c.globalAlpha*=1-f;
 shape(c,'#d9d4ff','M-7 -4 Q-6 -11 0 -10 Q8 -9 7 -3 L5 1 L3 1 L3 5 L-3 5 L-3 1 L-6 0 Z');
 shape(c,'#433f71','M-5 -5 L-1 -3 Q-4 1 -5 -5 M5 -5 L1 -3 Q4 1 5 -5 M0 -2 L1 1 L-1 1 Z');
 for(let j=-1;j<=1;j++)line(c,'#585981',.59,j*1.6,3,j*1.6,5);
 for(const a of [-1,1]){
  c.save();c.scale(a,1);c.rotate(-.3+.42*sin(4*t));
  shape(c,'#b4aff5bd','M4 5 Q13 0 14 -9 Q17 -4 12 2 L15 0 Q11 9 4 8 Z');c.restore();
 }
 c.restore();
 for(let j=0;j<17;j++){
  const x=sin(7*j+t)*(4+17*f),y=cos(j*3)*6-f*(11+j);
  halo(c,x,y,1.2+f*1.5,'#eae6ffed');
 }
}
function raven(c,flight,t,i){
 c.scale([1,1.18,.92][i],[1,1.12,.93][i]);
 if(i===1)shape(c,'#161628','M-3 0 L-14 2 L-10 3 L-13 5 L-3 2');
 if(i===2)shape(c,'#293042','M-2 1 Q-8 0 -14 -2 L-11 1 L-15 0 L-11 3 L-3 2');

 if(!flight){
  for(const x of [-2,1]){
   line(c,'#141322',.9,x,-1,x+1,4,x+3,5);
   line(c,'#161529',.65,x+1,4,x-1,5);
  }
  shape(c,'#10101e','M-1 -4 Q-6 -4 -8 1 L-13 4 L-9 4 L-10 5 L-4 3 Q4 4 5 -3 Z','#75849e');
  shape(c,'#292e49','M1 -3 Q-3 -6 -9 2 Q-4 2 1 -3');
  for(let i=0;i<4;i++)line(c,'#62718c',.45,-2-i,-3+i,-6-i,.5+i*.6);
  if(i===1)shape(c,'#949ba6','M-4 -4 Q-1 -5 3 -2 L4 1 Q0 4 -4 2 L-1 0 Z');
  if(i===2)shape(c,'#395179','M-1 -3 Q-4 -5 -9 1 L-4 -1 L-6 1 Z');
  c.translate(2,-3+(i===2?3*Math.pow(Math.max(0,sin(t*4)),6):0));c.rotate(.16*sin(t*2));
 }else{
  shape(c,'#111221','M-10 -3 L-4 -1 Q3 -5 5 0 Q2 4 -4 1 L-10 3 Q-12 0 -10 -3','#636988');
  for(const side of [-1,1]){
   c.save();c.scale(1,side*((i===1?.94+.18*sin(t*12):i===2?.62+.4*sin(t*22):.66+.34*sin(t*17))));c.rotate(.22*cos(t*17));
   shape(c,'#17182c','M3 0 Q5 -6 1 -10 L-6 -17 Q-6 -15 -4 -12 L-9 -16 Q-9 -14 -5 -10 L-11 -13 Q-11 -11 -6 -8 L-11 -9 L-6 -6 L-9 -6 Q-5 -2 -4 0','#77839a');
   shape(c,['#343952','#89939e','#385584'][i],'M2 -1 Q4 -8 -3 -11 L-1 -7 L-5 -8 L-2 -5 L-5 -5 Z');
   c.restore();
  }
  c.translate(4,1);
 }
 shape(c,'#10111d','M-3 1 C-4 -5 1 -6 3 -3 L7 -1 L3 -.9 Q2 2 1 3 L0 2 L-1 3 Z','#6c7688');
 shape(c,'#586887','M-2 -2 Q-1 -5 2 -3 Q0 -3 -2 -2');
 if(i===1)shape(c,'#151525','M1 -3 Q8 -4 9 0 L5 -1 L1 -1');
 if(i===2)shape(c,'#98b1c3','M-3 -3 Q-3 1 1 2 L-3 1 L-5 -2 Z');
 line(c,'#818798',.55,3,-2.8,6,-1.5);c.fillStyle='#ffe8af';c.fillRect(1,-2.6,.92,.87);
}
function soul(c,time){
 halo(c,0,0,24,'#60dfdd98');
 const g=c.createLinearGradient(0,-10,0,17);
 g.addColorStop(0,'#e2fff9');g.addColorStop(.47,'#77dadfce');g.addColorStop(1,'#72caff00');
 c.save();c.transform(1,0,.24*sin(time*3),1,0,0);
 shape(c,g,'M-12 10 C-7 7 -11 -2 -6 -4 C-4 -14 4 -16 6 -4 C12 -1 7 6 13 10 L6 6 Q4 10 10 18 Q-2 14 0 6 L-4 19 Q-8 14 -6 6 Z');
 shape(c,'#1a495d','M-4 -4 Q0 -13 4 -4 Q3 1 0 1 Q-3 0 -4 -4');
 shape(c,'#e0fff7','M-6 -3 Q-1 -17 5 -6 Q1 -10 -6 -3 M-7 1 L0 4 L6 0 Q0 8 -7 1');
 for(const a of [-1,1]){
  line(c,'#efffff',.98,a*2.6,-4,a*.9,-3.4);
  line(c,'#b0f6f5aa',.7,a*5,-1,a*7,4,a*6,7,a*9,11);
 }
 c.restore();
}

export function burial(c,b,x,y,votive){
 const k=hash(x,y,17),t=b.time;
 if(k<.49){const a=x%4===1?-1:1;web(c,-5*a,-6,a*(7+k*9),8+hash(x,y,7)*5,x+y)}
 if(k>.64){
  c.save();c.rotate(k*15);
  for(let j=0;j<3;j++){
   c.rotate(1.7+hash(x,y,j));let a=0,d=0;
   for(let i=1;i<=6;i++){
    const u=i*1.78,h=hash(x+i,y,j)*4-2;
    line(c,'#d2c6bba6',1.1,a,d+.62,u,h+.62);
    line(c,'#191625',1.6-i*.21,a,d,u,h);
    if(i===3)line(c,'#201928',.68,u,h,u-1,h+2,u+1,h+4);
    a=u;d=h;
   }
  }
  c.restore();
 }
 if(!votive)return;
 const u=x%4===1?-11:11,h=sin(t*7+x)+cos(t*11+y),cycle=(t+x*.7+y)%12;
 c.fillStyle='#352336';c.fillRect(u-2,5,4,6);c.fillStyle='#e1cbaa';c.fillRect(u-1.3,5,2.6,5);
 if(cycle<8){
  halo(c,u,4,15+h,'#ff8724ce');halo(c,u,4,5,'#ffcb4aef');
  c.fillStyle='#fff3b6';c.beginPath();c.ellipse(u,3,1.2,2.4+h*.23,.15*h,0,6.29);c.fill();
 }else{

  line(c,'#30202a',.8,u,6,u-.4,4);
  for(let i=0;i<25;i++){
   const p=(i/25+t*.42)%1;
   c.save();c.globalAlpha=(1-p)*.33;
   halo(c,u+p*(3*sin(p*7-t*2+x)+4*p),4-p*19,.97+p*3.7,'#e2e6ee');
   c.restore();
  }
 }
}
export function paintHaunt(c,b){
 const {posts,corners,graves}=prepare(b),t=b.time;
 c.save();c.translate(EDGE,EDGE);
 if(posts.length>1)for(let i=0;i<3;i++){
  const cycle=24+4*i,time=t+i*9,idx=(Math.floor(time/cycle)+i*3)%posts.length;
  const [x,y]=posts[idx],[u,v]=posts[(idx+1)%posts.length];
  const f=clamp((time%cycle-(cycle-3.4))/3.4);
  const startled=!f&&time%cycle<.65&&b.mobs.some(m=>Math.hypot(m.x*CELL-x,m.y*CELL-y)<50);
  const lift=startled?10+4*sin(t*6):0;
  c.save();c.translate(x+(u-x)*f,y+(v-y)*f-6-lift-[34,22,44][i]*sin(f*PI)+[0,5,3][i]*sin(f*PI*4));
  c.scale(u<x?-1.12:1.12,1.12);raven(c,f>0||startled,time,i);c.restore();
 }
 fog(c,b);
 for(let i=0;i<Math.min(graves.length,2);i++){
  const time=t+i*3.76,p=(time%8)/8;
  if(p>.78)continue;
  const [x,y]=graves[(i*7+Math.floor(time/8))%graves.length];
  c.save();c.translate(x,y-8);

  c.globalAlpha=.88*sin(p*PI/.78);spirit(c,time,p,i);c.restore();
 }
 c.restore();
}
