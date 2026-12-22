import {SIZE} from './field.js';
import {CELL,EDGE} from './terrain.js';
import {hash,noise} from './sea.js';

const span=()=>SIZE*CELL;
const {sin,cos,PI,abs,sqrt,min,max,floor}=Math;
const clamp=x=>min(1,max(0,x));
const smooth=x=>{const u=clamp(x);return u*u*(3-2*u)};
const xy=i=>[(i%SIZE+.5)*CELL,(floor(i/SIZE)+.5)*CELL];
const cache=new WeakMap();
function ink(c,col,...v){
 c.fillStyle=col;c.beginPath();c.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.closePath();c.fill();
}
function line(c,col,w,...v){
 c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.stroke();
}
function shade(c,x,y,r,h,color){
 c.save();c.translate(x,y);c.scale(1,h/r);
 const g=c.createRadialGradient(0,0,0,0,0,r);
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore()
}
function randomOf(seed){let n=0;return ()=>hash(n++,37,seed)}
function distances(cells){
 const N=span(),buf=new Float32Array(N*N);buf.fill(3600);
 for(const [x,y] of cells){
  const cx=(x+.5)*CELL,cy=(y+.5)*CELL;
  for(let v=max(0,floor(cy)-55);v<min(N,cy+55);v++){
   const y2=(v-cy)**2;
   for(let u=max(0,floor(cx)-55);u<min(N,cx+55);u++){
    const idx=v*N+u;buf[idx]=min(buf[idx],y2+(u-cx)**2);
   }
  }
 }
 for(let i=0;i<buf.length;i++)buf[i]=sqrt(buf[i]);
 return buf;
}
function roadField(b){
 const points=[];
 for(const route of b.lines){
  for(let i=0;i<route.length;i++){
   const [x,y]=route[i],[a,b]=route[i-1]||route[i],[u,v]=route[i+1]||route[i];
   for(let j=0;j<=14;j++){
    const t=j/14,w=(1-t)**2*.5,z=t*t*.5;
    points.push([x+w*(a-x)+z*(u-x),y+w*(b-y)+z*(v-y)]);
   }
  }
 }
 const road=distances(points),N=span();
 let a=road.map(d=>min(22,max(4,d))),tmp=new Float32Array(N*N);
 for(let pass=0;pass<3;pass++)for(const step of [1,N]){
  for(let j=0;j<N;j++){
   const start=step===1?j*N:j;
   let sum=0;
   for(let k=-18;k<N;k++){
    sum+=a[start+max(0,min(N-1,k+9))*step];
    if(k>=0){tmp[start+k*step]=sum/19;sum-=a[start+max(0,k-9)*step]}
   }
  }
  [a,tmp]=[tmp,a];
 }
 for(let i=0;i<road.length;i++){
  const d=road[i],curved=13+(a[i]-12.6)*1.54;
  road[i]+=(curved-d)*smooth((d-3)/7)*smooth((31-d)/10);
 }
 return road;
}
function relief(b,roads){
 const N=span(),alt=new Float32Array(N*N),random=randomOf(b.sand.seed);
 for(const group of b.sand.dunes){
  const points=group.map(xy),xs=points.map(a=>a[0]),ys=points.map(a=>a[1]);
  const cx=xs.reduce((a,z)=>a+z)/xs.length,cy=ys.reduce((a,z)=>a+z)/ys.length;
  let xx=0,xy0=0,yy=0;
  for(const [u,v] of points){xx+=(u-cx)**2;xy0+=(u-cx)*(v-cy);yy+=(v-cy)**2}
  const a=.5*Math.atan2(2*xy0,xx-yy),C=cos(a),S=sin(a);
  const rx=19+max(...points.map(([u,v])=>abs((u-cx)*C+(v-cy)*S)));
  const ry=25+max(...points.map(([u,v])=>abs((v-cy)*C-(u-cx)*S)));
  const bend=.52+random()*.34,ph=random()*6;
  for(let y=max(0,min(...ys)-50);y<min(N,max(...ys)+51);y++)
   for(let x=max(0,min(...xs)-50);x<min(N,max(...xs)+51);x++){
    const i=y*N+x;if(roads[i]<14)continue;
    const u=((x-cx)*C+(y-cy)*S)/rx,v=((y-cy)*C-(x-cx)*S)/ry;
    let density=0;
    for(const [tx,ty] of points)density+=Math.exp(-((x-tx)**2+(y-ty)**2)/790);
    const mask=smooth(density/2.1)*smooth((roads[i]-14)/18);
    const crest=v-bend*(u*u-.26)-.102*sin(u*5+ph);
    const width=.56-.24*Math.tanh(crest*17);
    const h=Math.exp(-1.65*u*u-(crest/width)**2);
    const echo=Math.exp(-2.8*(u+.28)**2-(((crest+.59+.09*sin(5*u))/.24)**2));
    alt[i]=max(alt[i],mask*(14+33*h+10*echo));
   }
 }
 return alt;
}
function lagoon(water,seed){
 const N=span(),wet=new Float32Array(N*N),centers=water.map(xy);
 wet.fill(65);
 const xs=centers.map(p=>p[0]),ys=centers.map(p=>p[1]);
 for(let y=max(0,min(...ys)-76);y<min(N,max(...ys)+76);y++)
  for(let x=max(0,min(...xs)-76);x<min(N,max(...xs)+76);x++){
   let density=0;
   for(const [u,v] of centers)density+=Math.exp(-((x-u)**2+(y-v)**2)/702);
   const drift=6*(noise(x/25,y/25,seed+45)-.5)+2*(noise(x/8,y/8,seed+46)-.5);
   wet[y*N+x]=Math.sqrt(max(0,420-702*Math.log(density)))+drift;
  }
 return wet;
}
function duneFoot(b,N){
 let a=new Float32Array(N*N),z=new Float32Array(N*N);
 for(const group of b.sand.dunes)for(const i of group){
  const [x,y]=xy(i);
  for(let j=y-CELL/2;j<y+CELL/2;j++)a.fill(1,j*N+x-CELL/2,j*N+x+CELL/2);
 }
 for(let pass=0;pass<3;pass++)for(const step of [1,N]){
  for(let j=0;j<N;j++){
   const start=step===1?j*N:j;
   let sum=0;
   for(let k=-28;k<N;k++){
    sum+=a[start+max(0,min(N-1,k+14))*step];
    if(k>=0){z[start+k*step]=sum/29;sum-=a[start+max(0,k-14)*step]}
   }
  }
  [a,z]=[z,a];
 }
 const seed=b.sand.seed;
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++){
  if(a[i]<.04)continue;
  const sweep=noise((x+.42*y)/47,y/39,seed+73)-.5;
  const eddy=noise(x/23,(y-.31*x)/21,seed+89)-.5;
  a[i]=clamp(a[i]+(.38*sweep+.154*eddy)*sin(PI*a[i]));
 }
 return a;
}
function soil(c,b){
 const {seed,water}=b.sand,N=span(),n=Math.round(N*c.getTransform().a);
 const foot=duneFoot(b,N),roads=roadField(b),dunes=relief(b,roads),wet=lagoon(water,seed);
 const tile=document.createElement('canvas');tile.width=tile.height=n;
 const g=tile.getContext('2d'),im=g.createImageData(n,n);
 for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i*N/n,y=j*N/n,u=floor(x),v=floor(y),idx=v*N+u;
  const low=noise(x/94,y/83,seed),mid=noise(x/27,y/24,seed+2),speck=noise(x/4,y/4,seed+7);
  const grain=(hash(i,j,seed)-.5)*24+(speck-.5)*17;
  const drift=y*.69+x*.38+10*mid+13*low+1.3*sin(y*.13+x*.09);
  const stripe=sin(drift*1.03+1.7*noise(x/11,y/9,seed))*5;
  const height=dunes[idx];
  const dx=(dunes[idx+(u<N-1?1:0)]-dunes[idx-(u?1:0)])*.5;
  const dy=(dunes[idx+(v<N-1?N:0)]-dunes[idx-(v?N:0)])*.5;
  const slope=(.55*dx+.87*dy)/sqrt(1+dx*dx+dy*dy);
  const softness=smooth(height/16);
  const phase=drift*1.52+height*.29+mid*3;
  const waves=(sin(phase)+.32*sin(phase*2))*(1.7+softness*6.5);
  const light=(slope>0?65:125)*slope+height*.45+softness*4;
  const h=(low-.5)*38+(mid-.5)*19+grain*.74+stripe*.51+waves+light;
  let r=220+h*.83,g0=178+h,blue=114+h*.78;
  const edge=roads[idx]+(speck-.5)*2.3+(mid-.5)*3.3;
  if(edge<21){
   const w=smooth((15-edge)/4),rim=37*smooth((20-edge)/5)*(1-w);
   const path=grain*.99+mid*18+low*28+noise(x/9,y/10,seed+11)*17+7*sin(x*.25+y*.34+mid*9);
   r=r*(1-w)+w*(222+path*.7)-rim;
   g0=g0*(1-w)+w*(185+path)-rim;
   blue=blue*(1-w)+w*(130+path*1.1)-rim*.8;
  }
  const lake=wet[idx]+(speck-.5)*1.5;
  if(lake<55&&edge>14){
   const a=smooth((53-lake)/23)*smooth((edge-14)/6),lush=noise(x*.13,y*.13,seed+12);
   const green=grain*1.3+lush*56;
   r+=(74+green-r)*a;g0+=(105+green-g0)*a;blue+=(38+green*.47-blue)*a;
   const z=smooth((33-lake)/12),damp=smooth((25-lake)/6);
   const sand=grain*.82+mid*18-37*damp;
   r+=(222+sand-r)*z;g0+=(187+sand-g0)*z;blue+=(116+sand*.74-blue)*z;
   const waterMix=smooth((21-lake)/7),depth=smooth((18-lake)/20);
   const light=grain*.29+mid*16+speck*6+12*sin(x*.12+y*.07+mid*5)*depth;
   r+=(103-109*depth+light-r)*waterMix;g0+=(205-99*depth+light-g0)*waterMix;blue+=(173-56*depth+light-blue)*waterMix;
  }
  const vignette=1-.12*max(0,1-min(x,y,N-x,N-y)/37);
  im.data[k++]=r*vignette;im.data[k++]=g0*vignette;im.data[k++]=blue*vignette;im.data[k++]=255;
 }
 g.putImageData(im,0,0);c.drawImage(tile,0,0,N,N);
 const mask=document.createElement('canvas');mask.width=mask.height=N;
 const mc=mask.getContext('2d'),pixels=mc.createImageData(N,N);
 for(let i=0;i<foot.length;i++)pixels.data[i*4+3]=209*smooth(foot[i]/.78);
 mc.putImageData(pixels,0,0);
 return {roads,wet,dunes,mask};
}
function rock(c,x,y,w,h){
 shade(c,x+w*.3,y+h*.56,w*1.55,h,'#421b1ad9');
 ink(c,'#743f2b',x-w,y,x-w*.35,y-h,x+w*.72,y-h*.6,x+w,y+h*.27,x+w*.34,y+h*.9,x-w*.67,y+h*.58);
 ink(c,'#af6441',x-w,y,x-w*.31,y-h,x+w*.69,y-h*.58,x+w*.15,y+h*.41,x-w*.55,y+h*.25);
 ink(c,'#eca463',x-w,y,x-w*.31,y-h,x+w*.69,y-h*.58,x+w*.06,y-h*.47);
 line(c,'#ffd495',.65,x-w,y,x-w*.31,y-h,x+w*.4,y-h*.7);
}
function breeze(t,seed){
 const phase=t*.61+seed%17,gust=.5+.5*sin(t*.48+seed);
 const vx=1+1.1346*cos(phase),vy=.98*.61*.73*cos(phase*.73)-.12;
 const scale=(.65+.35*gust)/2.14;
 return {phase,gust,x:vx*scale,y:vy*scale,angle:Math.atan2(vy,vx)};
}
function growPalm([x,y,seed]){
 const r=randomOf(seed),size=.78+r()*.37,lean=r()*11-6,h=5+r()*7;
 const fronds=[],rotation=r()*6.28,count=10+floor(r()*6);
 const tones=r()<.5?['#274936','#206340','#458039','#79a63f','#b8c951']:['#163d36','#215c47','#348051','#66a14b','#a3c45b'];
 for(let j=0;j<count;j++){
  const f=j/count,a=rotation+j*2.399+(r()-.5)*.67;
  const length=(24-11*f)*( .76+r()*.46),bend=(r()-.5)*13;
  const width=2.35+r()*1.9,level=floor(f*4),dry=j<2&&r()<.49;
  const tile=document.createElement('canvas');tile.width=144;tile.height=104;
  const g=tile.getContext('2d');g.scale(4,4);g.translate(2,13);
  const spine=u=>bend*u*u+sin(u*PI)*1.35;
  for(const d of [-1,1]){
   const n=12+floor(r()*6);
   for(let k=n-1;k>=0;k--){
    const u=.06+.88*(k+r()*.45)/n,v=min(1,u+.066);
    const w=d*width*sin(PI*u)**.63*(.66+.54*r())*(r()<.09?.46:1);
    const end=min(1.05,u+.105+r()*.10);
    g.globalAlpha=.79+.21*r();g.fillStyle=dry?(d<0?'#b28b42':'#755a2b'):tones[level+(d<0?1:0)];
    g.beginPath();g.moveTo(length*u,spine(u));
    g.quadraticCurveTo(length*(u+.06),spine(u)+w*.86,length*end,spine(end)+w);
    g.quadraticCurveTo(length*(v+.028),spine(v)+w*.25,length*v,spine(v)-d*.28);
    g.fill();
   }
  }
  g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(length*.5,2.4,length,bend);
  g.strokeStyle=dry?'#c7a465':'#cfda798c';g.lineWidth=.43;g.stroke();
  fronds.push({tile,a,flex:.7+r()*.55,phase:r()*6.28});
 }
 return {x,y,seed,size,lean,h,fronds};
}
function palm(c,p,t,weatherSeed){
 const {x,y,seed,size,lean,h,fronds}=p;
 const w=breeze(t-.12-.17*size,weatherSeed),force=Math.hypot(w.x,w.y);
 const dx=lean+w.x*4.3,dy=-h+w.y*4.3;
 c.save();c.translate(x,y);c.scale(size,size);
 shade(c,dx+4,dy+8,23,16,'#192315b8');
 for(const [color,width,off] of [['#574025',4,0],['#cb9451',1.45,-.7]]){
  c.beginPath();c.moveTo(off,2);c.quadraticCurveTo(lean*.33-2+off,-h*.65,dx+off,dy);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
 }
 c.translate(dx,dy);shade(c,0,1,12,10,'#0b2519cb');
 for(const {tile,a,flex,phase} of fronds){
  const u=cos(a),v=sin(a),flutter=force*sin(t*5.1+phase+seed)*.087;
  const k=flex*(.31+.055*sin(t*3+phase));
  c.save();c.transform(u+k*w.x-v*flutter,v+k*w.y+u*flutter,-v,u,0,0);
  c.drawImage(tile,-2,-13,36,26);c.restore();
 }
 c.restore();
}

function gateway(c,lane,seed){
 const [[x,y],[u,v]]=lane,rand=randomOf(seed);
 c.save();c.translate((x+.5)*CELL,(y+.5)*CELL);c.rotate(Math.atan2(x-u,v-y));c.translate(0,-15);
 shade(c,0,14,48,21,'#3e1716db');
 for(const d of [-1,1]){
  c.save();c.scale(d,1);
  for(let j=0;j<18;j++)rock(c,19+rand()*21,rand()*22,3+rand()*6,3+rand()*5);
  c.restore();
 }
 const pit=c.createLinearGradient(0,0,0,33);
 pit.addColorStop(0,'#120e1a');pit.addColorStop(.54,'#291820');pit.addColorStop(1,'#70301400');
 c.fillStyle=pit;c.fillRect(-16,0,32,34);
 for(let j=0;j<4;j++){
  c.fillStyle=['#59382b','#916048','#bf8453','#e9b77b'][j];c.fillRect(-13,21+j*2.6,26,2.1);
 }
 for(const d of [-1,1]){
  c.save();c.scale(d,1);
  for(let j=0;j<6;j++){
   const v=j*4.4;
   ink(c,'#563028',12,v,31,v,33,v+5,11,v+5);
   ink(c,j%2?'#c47d44':'#d49a5a',14,v,30,v,31,v+3.65,13,v+3.65);
   line(c,'#ffda8b',.8,14,v,30,v);
   line(c,'#764131',.74,19+j%2*5,v,19+j%2*5,v+3);
  }
  ink(c,'#422528',15,0,28,0,29,28,14,28);
  c.fillStyle='#23616b';c.fillRect(16,0,10,26);
  for(const j of [0,4,20,24]){
   c.fillStyle='#c98834';c.fillRect(14,j,14,3);
   line(c,'#ffe5a1',1,14,j,28,j);
  }
  ink(c,'#ebb545',21,7,24,13,21,19,18,13);
  ink(c,'#8e3319',21,9,22.7,13,21,17,19.3,13);
  line(c,'#ffd875',1,16,27,26,27);
  c.restore();
 }
 c.fillStyle='#29151a';c.fillRect(-18,0,36,8);
 c.fillStyle='#c78b45';c.fillRect(-18,0,36,5);
 for(const d of [-1,1])for(let j=0;j<5;j++){
  const u=d*(5+j*2);
  line(c,'#183f4d',1.8,u,1,u+d*2,6-j*.72);
 }
 shade(c,0,3,9,9,'#ff9d27ff');
 ink(c,'#ffda73',0,-2,5,3,0,9,-5,3);
 ink(c,'#27c0b4',0,0,3,3,0,7,-3,3);
 c.restore();
}
function haze(seed){
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=192;
 const g=canvas.getContext('2d'),im=g.createImageData(384,192);
 for(let j=0,k=0;j<192;j++)for(let i=0;i<384;i++){
  const x=i/384,y=j/192;
  const a=noise(x*6,y*4,seed),b=noise(x*14,y*12+a*2,seed+1),f=noise(x*33,y*35+b,seed+2);
  const envelope=sin(PI*x)**1.42*sin(PI*y)**1.55;
  const h=clamp((.5*a+.36*b+.14*f-.21)*1.8);
  im.data[k++]=216+39*h;im.data[k++]=163+71*h;im.data[k++]=93+88*h;
  im.data[k++]=255*envelope*smooth(h*1.33);
 }
 g.putImageData(im,0,0);return canvas;
}
export function paintDesert(c,b){
 const N=span(),seed=b.sand.seed,rand=randomOf(seed+180);
 c.save();c.translate(EDGE,EDGE);c.beginPath();c.rect(0,0,N,N);c.clip();
 const {roads,wet,dunes,mask}=soil(c,b);
 for(let j=0;j<6300;j++){
  const x=rand()*N,y=rand()*N,i=floor(y)*N+floor(x),d=roads[i];
  if(wet[i]<20)continue;
  if(d>13&&d<18&&rand()<.66){
   rock(c,x,y,.75+rand()*1.52,.52+rand()*1.03);continue;
  }
  if(d>18&&rand()<.014&&dunes[i]<1){
   for(let k=0;k<6;k++)rock(c,x+rand()*9,y+rand()*7,1+rand()*3,1+rand()*2);
  }else{
   const long=rand()*(d<14?2.5:5);
   line(c,j%3?'#ffedaf68':'#75312360',.4+rand()*.48,x,y,x+long,y-long*.48);
  }
 }
 for(let j=0;j<160;j++){
  const x=rand()*N,y=rand()*N,i=floor(y)*N+floor(x);
  if(roads[i]<22||wet[i]<45||dunes[i]>4)continue;
  const h=rand();
  shade(c,x+1,y+2,10,6,'#64291db0');
  if(h<.39){
   for(let k=0;k<13;k++){
    const a=k*2.4,r=2+rand()*6;
    const u=x+r*cos(a),v=y+.75*r*sin(a)-1;
    ink(c,k<5?'#5d5530':k<10?'#868336':'#c1b957',x-1,y,u,v,x+1.4,y+1);
    line(c,'#ead78a',.38,x,y,u,v);
   }
  }else if(h<.78){
   for(let k=0;k<7;k++)rock(c,x+rand()*11-5,y+rand()*7-3,1+rand()*4,.8+rand()*2.8);
  }else{
   for(let k=-4;k<=4;k++)line(c,k%2?'#f1bb5c':'#89501e',1,x,y,x+k*1.25,y-3-rand()*4);
  }
 }
 dryPatches(c,b,roads,wet,dunes);
 const palms=[],water=b.sand.water;
 const bank=[];
 for(let j=0;j<3100;j++){
  const x=rand()*N,y=rand()*N,idx=floor(y)*N+floor(x);
  if(wet[idx]<22||wet[idx]>38||roads[idx]<22)continue;
  bank.push([x,y]);
 }
 for(const [x,y] of bank){
  const [a,b0]=water.map(xy).sort(([u,v],[p,q])=>Math.hypot(x-u,y-v)-Math.hypot(x-p,y-q))[0];
  const angle=Math.atan2(y-b0,x-a),px=a+11*cos(angle),py=b0+11*sin(angle);
  if(palms.length<4&&palms.every(([u,v])=>Math.hypot(px-u,py-v)>35)&&roads[floor(py)*N+floor(px)]>32)
   palms.push([px,py,seed+floor(x+y*17)]);
  else{
   for(let k=-3;k<=3;k++)line(c,k%2?'#42682b':'#a6bb3f',1.4,x,y,x+k*1.2,y-5+abs(k));
  }
 }
 const pool=makePool(wet,water);
 for(let i=0;i<pool.points.length;i+=17){
  const [x,y,d]=pool.points[i];
  if(d>17&&d<22&&rand()<.22)rock(c,x,y,.65+rand()*1.55,.52+rand());
 }
 for(let i=1;i<SIZE;i++){
  line(c,'#602e2930',.65,0,i*CELL,N,i*CELL);
  line(c,'#602e2930',.65,i*CELL,0,i*CELL,N);
 }
 for(const [i,lane] of b.lines.entries())gateway(c,lane,seed+i);
 const dust=document.createElement('canvas');dust.width=dust.height=N;
 cache.set(b,{weeds:tumbleweeds(b),pool,palms:palms.map(growPalm),mask,dust,clouds:[haze(seed),haze(seed+19),haze(seed+81)]});
 c.restore();
}
export function desertLife(c,b,t){
 const data=cache.get(b);if(!data)return;
 c.save();c.translate(EDGE,EDGE);
 rollWeeds(c,data.weeds,t,b.sand.seed);
 ripple(c,data.pool,t,b.sand.seed);
 for(const tree of data.palms)palm(c,tree,t,b.sand.seed);
 c.restore();
}
export function sandstorm(screen,b,t){
 const data=cache.get(b);if(!data)return;
 const N=span(),seed=b.sand.seed;
 const c=data.dust.getContext('2d');
 c.clearRect(0,0,N,N);c.save();
 const {gust,phase,angle:gustAngle}=breeze(t,seed);
 c.fillStyle='rgba(246,210,142,'+(.065+.095*gust)+')';c.fillRect(0,0,N,N);
 c.imageSmoothingEnabled=true;
 const wind=t+sin(phase)*1.86;
 const cross=sin(phase*.73)*1.02+.26*sin(t*1.23+seed);
 const wrap=x=>((x+48)%696+696)%696-48;
 for(let i=0;i<9;i++){
  const lane=i%3,swirl=phase+i*4.1;
  const x=((wind*(29+i*2)+i*167+seed%490)%1500)-450;
  const y=54+(i*131)%558+43*sin(swirl)+36*cross;
  const size=.83+lane*.09+.045*sin(swirl);
  c.save();c.translate(x,y);c.rotate(-.11+.35*cos(phase*.73)+.22*cos(swirl));
  c.scale(size,.65+.24*lane+.16*sin(swirl));
  c.globalAlpha=.66+.21*gust+.12*cos(swirl);
  c.drawImage(data.clouds[lane],-429,-161,858,322);c.restore();
 }
 c.globalCompositeOperation='destination-out';c.globalAlpha=1;
 c.drawImage(data.mask,0,0);c.restore();
 screen.drawImage(data.dust,EDGE,EDGE,N,N);
 screen.save();screen.translate(EDGE,EDGE);
 screen.beginPath();screen.rect(0,0,N,N);screen.clip();

 for(let i=0;i<460;i++){
  const v=hash(i,3,seed),p=hash(i,6,seed),q=hash(i,12,seed);
  const spin=t*(1.45+v*2.7)+p*32,eddy=i%7===0;
  const speed=eddy?36+v*27:66+v*v*163;
  const radius=eddy?16+q*26:2+v*4;
  const x=wrap(p*696+wind*speed+radius*cos(spin));
  const y=wrap(q*696+speed*(.98*sin(phase*.73)-t*.12)+radius*sin(spin)+12*sin(phase+q*23));
  const a=eddy?spin+1.57:gustAngle+.16*sin(spin);
  const l=(.85+v**6*14)*(.82+.38*cos(phase));
  screen.globalAlpha=(.43+gust*.35)*(.8+.2*sin(spin));
  if(i%13){
   line(screen,i%5?'#fff1c4cc':'#925122a1',.45+q*.85,x,y,x+l*cos(a),y+l*sin(a));
   continue;
  }
  screen.save();screen.translate(x,y);screen.rotate(spin*(i%2?1:-1));
  const scale=.56+v*.73;
  screen.scale(scale,scale*(.45+.55*abs(cos(spin*.7))));
  if(i%3===0){
   ink(screen,'#835022',-4,0,-1,-1.7,2,-1,4,.5,0,1.7);
   line(screen,'#e4b35c',.85,-3,0,1,-.4,3,.4);
  }else if(i%3===1){
   line(screen,'#794220',1.15,-4,1,0,0,3,-2);
   line(screen,'#b97a39',.85,0,0,2,1);
  }else{
   screen.strokeStyle='#ad6c26';screen.lineWidth=1.3;screen.beginPath();
   screen.moveTo(-5,1);screen.quadraticCurveTo(1,-3,5,0);screen.stroke();
  }
  screen.restore();
 }
 screen.restore();
}

function makePool(wet,water){
 const N=span(),points=[],cells=water.map(xy);
 const x0=min(...cells.map(p=>p[0]))-32,y0=min(...cells.map(p=>p[1]))-32;
 const canvas=document.createElement('canvas');
 canvas.width=max(...cells.map(p=>p[0]))-x0+32;
 canvas.height=max(...cells.map(p=>p[1]))-y0+32;
 const g=canvas.getContext('2d'),im=g.createImageData(canvas.width,canvas.height);
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const u=x+x0,v=y+y0;
  if(u<0||v<0||u>=N||v>=N)continue;
  const d=wet[v*N+u];
  if(d<22)points.push([u,v,d,4*(y*canvas.width+x),smooth((21-d)/6)]);
 }
 return {canvas,g,im,points,x0,y0};
}
function ripple(c,p,t,seed){
 const w=breeze(t-.23,seed),force=Math.hypot(w.x,w.y);
 const dir=Math.atan2(w.y,w.x+.38),a=cos(dir),b=sin(dir);
 const travel=10*(t+1.39*sin(w.phase)),pixels=p.im.data;
 for(const [x,y,d,k,fade] of p.points){
  const u=x-p.x0-p.canvas.width*.5,v=y-p.y0-p.canvas.height*.5;
  const along=u*a+v*b,across=v*a-u*b;
  const phase=(along-travel)*1.08+1.2*sin(across*.32+t)+.58*sin(v*.57+u*.28-t);
  const wave=sin(phase)+.59*sin(phase*1.46+across*.22+t)+.36*sin(u*.64-v*.75-t*2);
  const glint=smooth((wave-.91)/.91);
  const wash=smooth(1-abs(d-17.9-1.1*sin(phase*.46))*.8);
  const bright=wave>0||wash>.1;
  pixels[k]=bright?216:6;pixels[k+1]=bright?255:82;pixels[k+2]=bright?246:107;
  pixels[k+3]=(fade*(abs(wave)*26+glint*112)+wash*78)*(.26+.86*force);
 }
 p.g.putImageData(p.im,0,0);c.drawImage(p.canvas,p.x0,p.y0);
}

function dryPatches(c,b,roads,wet,dunes){
 const r=randomOf(b.sand.seed+912),N=span();
 for(let i=0;i<85;i++){
  const x=14+r()*(N-28),y=14+r()*(N-28),k=floor(y)*N+floor(x);
  if(wet[k]<53||dunes[k]>1||roads[k]<29)continue;
  c.save();c.translate(x,y);c.rotate(i%3===2?(r()-.5)*.18:r()*6.28);
  if(i%3===0){
   shade(c,0,0,22,16,'#99502555');
   for(let j=0;j<4;j++){
    c.rotate(1.2+r()*.65);
    const a=r()*5-2;
    line(c,'#8b52247c',.8,0,0,4,a,8,a-2,12,a,17,a-1);
    line(c,'#88401d66',.55,8,a-2,9,a-6,12,a-8);
    line(c,'#fff2bf9e',.6,0,1,4,a+1,8,a-1);
   }
  }else if(i%3===1){
   const sc=.65+r()*.85;
   c.scale(sc,sc);c.lineCap='round';
   function twig(x,y,a,len,w,depth){
    const bend=(r()-.5)*1.2;
    const u=x+len*.53*cos(a),v=y+len*.53*sin(a);
    const tx=u+len*.47*cos(a+bend),ty=v+len*.47*sin(a+bend);
    line(c,'#75432153',w+1,x+1,y+1,u+1,v+1,tx+1,ty+1);
    line(c,'#704222',w,x,y,u,v,tx,ty);
    line(c,'#d9aa68',w*.43,x,y-.42,u,v-.42,tx,ty-.42);
    if(depth){
     twig(tx,ty,a+bend+r()*.65-.32,len*(.54+r()*.33),w*.62,depth-1);
     if(r()<.8)twig(u,v,a+(r()<.5?-1:1)*(.52+r()*.89),len*(.41+r()*.42),w*.53,depth-1);
    }
   }
   twig(-9,0,0,8+r()*5,1.4+r()*2,2+floor(r()*2));
  }else{

   const sc=.87+r()*.34;c.scale(sc,sc);
   shade(c,3,3,13,9,'#603611ac');
   const tint=r()<.5?['#174638','#397955','#82a952']:['#304e2c','#648436','#afbf56'];
   function bud(x,y){
    for(let k=0;k<5;k++)line(c,k%2?'#bf402a':'#ff8240',1.65,x,y,x+2*cos(k*1.26),y+2*sin(k*1.26));
    line(c,'#fff08a',1.4,x,y,x+.5,y);
   }
   const kind=floor(r()*3);
   function head(x,y,w,n,flower){
    c.save();c.translate(x,y);c.rotate(-.16);
    shade(c,1,2,w*1.39,w*1.25,'#281d11df');
    c.scale(w,w);
    const turn=x*.4+y*.73;
    function lobes(){
     c.beginPath();
     for(let k=0;k<=n*6;k++){
      const a=k*PI/(3*n),radius=.95+.045*cos(a*n)+.03*sin(3*a+turn);
      c.lineTo(radius*cos(a),radius*sin(a));
     }
     c.closePath();c.fill();
    }
    c.save();c.translate(0,.15);c.fillStyle='#224028';lobes();c.restore();
    const g=c.createRadialGradient(-.29,-.35,.02,0,0,1.04);
    g.addColorStop(0,'#bbcb65');g.addColorStop(.44,tint[2]);g.addColorStop(.8,tint[1]);g.addColorStop(1,tint[0]);
    c.fillStyle=g;lobes();
    for(let k=0;k<n;k++){
     const a=k*2*PI/n;
     c.save();c.rotate(a);
     c.beginPath();c.moveTo(.07,0);c.quadraticCurveTo(.48,.21,.98,0);
     c.quadraticCurveTo(.46,-.065,.07,0);c.fillStyle='rgba(18,54,29,.49)';c.fill();
     for(const f of [.38,.71,.95]){
      const v=-.046+.038*sin(k+f);
      line(c,'#fff0a1',.054,f,v,f+.12,v-.065);
      line(c,'#ebdb8a',.041,f,v,f+.11,v+.072);
     }
     c.restore();
    }
    shade(c,0,0,.32,.32,'#ecdc87ff');c.restore();
    if(flower)bud(x-w*.24,y-w*.29);
   }
   if(kind===0){
    head(-5,-4,4.9,7,false);head(5,-2,5.1,8,true);
    head(1,5,4.5,7,false);head(-2,0,5.3,8,true);
   }else if(kind===1){
    head(6,4,4.1,7,false);head(-2,-1,8.4,13,true);
   }else{
    head(-6,3,3.9,6,true);head(5,-5,3.6,6,false);head(0,0,6.5,9,false);}
   }
  c.restore();
 }
}
function tumbleweeds(b){
 const r=randomOf(b.sand.seed+817),N=span(),shore=b.sand.water.map(xy);
 return Array.from({length:3},(_,i)=>{
  const tile=document.createElement('canvas');tile.width=tile.height=96;
  const c=tile.getContext('2d');c.translate(48,48);c.scale(4,4);
  c.scale([1,.82,.98][i],[.75,1,.96][i]);
  shade(c,0,0,9,8,'#502c14fa');
  for(let j=0;j<[56,78,65][i];j++){
   c.rotate(r()*4);
   const a=2+r()*[8,6,9][i],h=r()*10-5,u=r()*6-3;
   const col=['#553019','#794327','#985b26','#c78939','#e6b966'][j%4===0?1:floor(j/17)];
   const end=5+r()*5;
   line(c,col,.42+r()*.52,-a,h,-a*.45,h*.5+u,1,u,end*.7,h*.4,end,h);
   line(c,col,.53,1,u,3,u-2,5+r()*3,u-3-r()*2);
   if(j%3===0)line(c,'#ffda8b',.37,-a,h-.4,-a*.45,h*.5+u-.4);
  }
  let y;
  for(let n=0;n<60;n++){
   y=40+r()*(N-80);
   if(shore.every(([,v])=>abs(v-y)>77))break;
  }
  return {tile,y,size:[24,21,28][i],phase:r()*6};
 });
}
function rollWeeds(c,items,t,seed){
 const w=breeze(t,seed),distance=t+1.86*sin(w.phase),N=span();
 c.save();c.beginPath();c.rect(0,0,N,N);c.clip();
 const path=distance*57+seed%271,cycle=floor(path/1210);
 const {tile,y,size,phase}=items[((cycle%items.length)+items.length)%items.length];
 const s=path-cycle*1210,x=s-27;
 if(x<N+20){
  const v=y+27*sin(w.phase*.73)+6*sin(s*.024+phase);
  const hop=abs(sin(s*.053))*min(1,abs(w.x)*2)*(3+5*abs(sin(s*.017)));
  shade(c,x+2,v+3,size*.57,4,'#69371bbe');
  c.save();c.translate(x,v-hop);c.rotate(s*2/size);
  c.drawImage(tile,-size/2,-size/2,size,size);c.restore();
 }
 c.restore();
}
