import {SIZE} from './field.js';
import {CELL,EDGE} from './terrain.js';
import {hash,noise} from './sea.js';

const span=()=>SIZE*CELL;
const {sin,cos,PI,abs,sqrt,min,max,floor}=Math;
const clamp=x=>min(1,max(0,x));
const smooth=x=>{const u=clamp(x);return u*u*(3-2*u)};
const xy=i=>[(i%SIZE+.5)*CELL,(floor(i/SIZE)+.5)*CELL];
const LAVA_RATE=20;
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
export function paintVolcano(c,b){
 const N=span(),{center,seed,flows}=b.volcano,r=randomOf(seed),[cx,cy]=center.map(i=>i*CELL+15);
 const n=max(1536,Math.ceil(N*c.getTransform().a));
 const liquid=new Uint32Array(n*n),phase=new Uint32Array(n*n),hot=[],roads=roadField(b),lava=new Float32Array(N*N);
 let count=0;
 const sources=new Set();
 b.tiles.forEach((v,i)=>{if(v==='lake'||v==='river')sources.add(i)});
 for(const i of sources){
  const [x,y]=xy(i);
  for(let v=max(0,y-49);v<min(N,y+50);v++)for(let u=max(0,x-49);u<min(N,x+50);u++)
   lava[v*N+u]+=Math.exp(-((v-y)**2+(u-x)**2)/470);
 }
 const tile=document.createElement('canvas');tile.width=tile.height=n;const g=tile.getContext('2d'),im=g.createImageData(n,n);
 for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i*N/n,y=j*N/n,p=floor(y)*N+floor(x),u=x-cx,v=y-cy,a=Math.atan2(v,u);
  const broad=noise(x/55,y/51,seed),m=noise(x/15,y/13,seed+7),f=noise(x/4,y/4,seed+9),grain=(hash(i,j,seed)-.5)*23;
  const fine=noise(x*.83,y*.83,seed+11),detail=(fine-.5)*26+grain;
  const fx=x-floor(x),fy=y-floor(y),right=p+(x<N-1?1:0),row=y<N-1?N:0;
  const sample=buf=>(1-fy)*(buf[p]*(1-fx)+buf[right]*fx)+fy*(buf[p+row]*(1-fx)+buf[right+row]*fx);
  const d=Math.hypot(u,v)+11*(m-.5)+6*sin(5*a)+4*cos(9*a)+5*(f-.5)+1.8*(fine-.5);
  const ridge=noise(a*30+2*m+f*.5,d/37,seed+12),strata=noise(a*69+f,d/17,seed+13);
  const cone=smooth((214-d)/52),rim=smooth((d-128)/20)*smooth((174-d)/26);
  const light=detail*.83+45*(m-.5)+44*(f-.5)+44*(broad-.5)+cone*((ridge-.5)*84+(strata-.5)*54-12-19*sin(a+.7))+rim*46-smooth((146-d)/18)*66;
  let R=58+light,G=54+light,B=64+light;
  const dist=sample(roads);
  const shore=dist-19+(m-.5)*5+(f-.5)*3+(fine-.5)*1.9;
  const depth=max(min(shore*.14,sample(lava)+(m-.5)*.42+(f-.5)*.27+(fine-.5)*.12-.72-2.4*cone),(126-d)/11);
  const glow=smooth((depth+.6)/.62),molten=smooth((depth+.025)/.055);
  R+=glow*148;G+=glow*27;B-=glow*12;
  const edge=dist+(f-.5)*3+(m-.5)*4+(fine-.5)*1.9;
  const grit=(fine-.5)*3+(m-.5)*3;
  const road=smooth((18-edge+grit)/9),bank=smooth((22-edge+grit)/10);
  const crack=abs(noise(x/11+m*.7,y/10+f*.23,seed+41)-.52);
  const base=light*.77+detail*.38+13*sin(f*7+m)-33*smooth((.032-crack)/.029);
  const warmth=glow*21;
  R+=(72+base+warmth-R)*bank;G+=(57+base-G)*bank;B+=(60+base-B)*bank;
  R+=(146+base+warmth-R)*road;G+=(120+base-G)*road;B+=(107+base-B)*road;
  const shelf=smooth((sample(lava)-.035)/.43)*smooth((dist-7)/8)*smooth((3-shore)/4)*(1-cone);
  const bounce=smooth((shore+5)/6),slate=light*.74+detail*.45+18*sin(f*6+m*4)-32*smooth((.06-crack)/.06);
  R+=(54+slate+bounce*146-R)*shelf;
  G+=(44+slate+bounce*32-G)*shelf;
  B+=(50+slate-bounce*10-B)*shelf;
  const along=max(abs(u),abs(v))-165,side=min(abs(u),abs(v))-45;
  if(along>-36&&along<44&&abs(side)<39&&u*(300-cx)>0&&v*(300-cy)>0){
   const wall=Math.hypot(side+1.4*sin(along*.2),max(0,11-along)*.94)+5*(m-.5)+3*(f-.5)+fine;
   const blend=smooth((along+35)/16)*smooth((42-along)/18)*smooth((38-abs(side))/11);
   const opening=smooth((17-wall)/1.3);
   const ledge=smooth((wall-16)/5)*smooth((31-wall)/10);
   const h=light*.64+ledge*(57+48*(strata-.5))-42*smooth((22-wall)/5)+13*sin(wall*1.16+ridge*5);

   const dark=smooth((along-4)/27),ember=smooth((19-wall)/3)*smooth((wall-11)/5)*(.23+f)*smooth((along+4)/13);
   R+=((57+h)*(1-opening)+(9+dark*(94+base))*opening+ember*145-R)*blend;
   G+=((49+h)*(1-opening)+(5+dark*(70+base))*opening+ember*32-G)*blend;
   B+=((55+h)*(1-opening)+(12+dark*(53+base))*opening+ember*6-B)*blend;
  }
  if(molten>0){
   const crust=noise(x/16+1.44*m+.22*f+.04*fine,y/15+m*.92+f*.22,seed+4);
   const vein=abs(crust-.5+.08*(fine-.5));
   const heat=clamp(.19+.44*m+.23*f+.45*smooth((.11-vein)/.09)-.54*smooth((vein-.14)/.16));
   R+=(52+heat*264+detail-R)*molten;G+=(14+heat**2*196+detail*.67-G)*molten;B+=(12+heat**4*54-B)*molten;
   liquid[count]=k;
   phase[count++]=((floor((d*.13+crust*7+m*4)*163)&1023)|((floor((a*6+crust*11+f)*163)&1023)<<10)|(floor(heat*255)<<20));
   if(i%9===0&&j%9===0&&r()<.18)hot.push([x,y,r()*6]);
  }
  im.data[k++]=R;im.data[k++]=G;im.data[k++]=B;im.data[k++]=255;
 }
 g.putImageData(im,0,0);
 c.save();c.translate(EDGE,EDGE);c.beginPath();c.rect(0,0,N,N);c.clip();c.drawImage(tile,0,0,N,N);
 for(let i=0;i<1300;i++){
  const x=r()*N,y=r()*N,p=floor(y)*N+floor(x);
  if(roads[p]<12||lava[p]>.36||Math.hypot(x-cx,y-cy)<140)continue;
  const w=roads[p]<20?.55+r()*1.28:1+r()**4*4;
  shade(c,x+1,y+2,w*1.8,w*1.5,'#100c16ed');
  ink(c,'#231f2a',x-w,y,x-w*.4,y-w,x+w,y-w*.4,x+w*.7,y+w*.8,x-w*.6,y+w*.4);
  ink(c,i%9?'#696375':'#a65b42',x-w,y,x-w*.4,y-w,x+w,y-w*.4,x,y);
  line(c,'#aa9290',.55,x-w,y,x-w*.4,y-w,x+w,y-w*.4);
 }
 for(let i=1;i<20;i++){
  line(c,'#e6dee41c',.6,i*30,0,i*30,N);line(c,'#e6dee41c',.6,0,i*30,N,i*30);
 }
 const sheet=document.createElement('canvas');sheet.width=sheet.height=n;
 const layer=sheet.getContext('2d'),surface=layer.createImageData(n,n);
 const wave=Float32Array.from({length:1024},(_,i)=>sin(i*PI/512));
 cache.set(b,{mist:plume(seed),cx,cy,hot,sheet,layer,surface,wave,liquid:liquid.slice(0,count),phase:phase.slice(0,count)});c.restore();
}
function flow(data,t){
 const pixels=data.surface.data;
 const {phase,liquid,wave}=data,offset=floor(t*217),turn=floor(t*136);
 for(let i=0;i<liquid.length;i++){
  const k=liquid[i],bits=phase[i],a=(bits>>10)&1023;
  const q=wave[(a+turn)&1023],w=wave[(bits-offset+floor(q*213))&1023]+wave[(a-turn)&1023];
  const h=clamp(((bits>>20)&255)/255+w*.24);
  pixels[k]=42+282*h;pixels[k+1]=10+190*h*h;pixels[k+2]=10+65*h*h*h*h;
  pixels[k+3]=158;
 }
 data.layer.putImageData(data.surface,0,0);
}
export function magma(c,b,t){
 const data=cache.get(b);if(!data)return;
 const {cx,cy,hot}=data;
 c.save();c.translate(EDGE,EDGE);
 const beat=floor(t*LAVA_RATE);
 if(data.beat!==beat){data.beat=beat;flow(data,t)}
 c.drawImage(data.sheet,0,0,600,600);
 shade(c,cx,cy,177,177,'#ff52005e');
 for(const [x,y,a] of hot){
  const q=sin(t*2.7+a+x*.04);
  if(q>.82){c.globalAlpha=(q-.82)*2;line(c,'#ffea79',1,x-1,y,x+q*2,y+cos(a+t));}
 }
 c.restore();
}
export function ash(c,b,t){
 const data=cache.get(b);if(!data)return;
 c.save();c.translate(EDGE,EDGE);c.beginPath();c.rect(0,0,600,600);c.clip();
 const {cx,cy}=data,s=b.volcano.seed;
 const heading=Math.atan2(300-cy,300-cx);
 for(let i=0;i<10;i++){
  const age=(t*.048+i*.1)%1,dist=age*745;
  const angle=heading+.28*sin(i*7.3)+.11*sin(t*.37+i);
  const width=156+age*285;
  c.save();c.translate(cx+dist*cos(angle),cy+dist*sin(angle));c.rotate(angle+.16*sin(t*.55+i));
  c.globalAlpha=.38*smooth(age*8)*smooth((1-age)*2.1);
  c.drawImage(data.mist,-width*.64,-width*.46,width*1.28,width*.92);c.restore();
 }
 for(let i=0;i<23;i++){
  const cycle=t/(1.7+hash(i,8,s)*2)+hash(i,9,s),age=cycle%1,n=floor(cycle);
  const a=heading+(hash(i,n+20,s)-.5)*1.9;
  const d=25+hash(i,n+40,s)*78+age*57;
  const x=cx+d*cos(a)+4*sin(i+age*7),y=cy+d*sin(a)-age*31;
  c.globalAlpha=sin(PI*age)**2*.86;
  line(c,age<.45?'#ffdd85':'#fd7326',.85,x,y,x+.95*cos(a),y+.95*sin(a)-.6);
 }
 c.restore();
}
function plume(seed){
 const tile=document.createElement('canvas');tile.width=tile.height=768;
 const g=tile.getContext('2d'),im=g.createImageData(768,768);
 for(let y=0,k=0;y<768;y++)for(let x=0;x<768;x++){
  const u=x/768,v=y/768,a=noise(u*5,v*7,seed),h=noise(u*12+a,v*18+2*a,seed+2);
  const f=noise(u*38+2*h,v*53+h,seed+7);
  const smoke=clamp(.87*a+.63*h+.29*f-.48);
  im.data[k++]=135+65*h;im.data[k++]=125+60*h;im.data[k++]=129+55*h;
  im.data[k++]=190*smoke*(sin(PI*u)*sin(PI*v))**1.7;
 }
 g.putImageData(im,0,0);return tile;
}
const bombs=new WeakMap();
function ejecta(p){
 if(bombs.has(p))return bombs.get(p);
 const seed=floor(p.angle*999999),r=randomOf(seed),tile=document.createElement('canvas');
 tile.width=tile.height=144;
 const g=tile.getContext('2d'),im=g.createImageData(144,144),ratio=.68+r()*.34;
 for(let y=0,k=0;y<144;y++)for(let x=0;x<144;x++,k+=4){
  const u=(x-72)/54,v=(y-72)/(54*ratio),a=Math.atan2(v,u);
  const f=noise(x/17,y/17,seed),grain=noise(x/4,y/4,seed+2);
  const margin=.96+.11*sin(3*a+p.angle)+.09*cos(5*a+seed)+.26*(f-.5)+.12*(grain-.5)-Math.hypot(u,v);
  if(margin<0)continue;
  const seam=abs(noise(x/42+f*.61,y/37+grain*.12,seed+5)-.5);
  const heat=max(smooth((.09-margin)/.085),smooth((.062-seam)/.055));
  const h=15+f*43+(grain-.5)*49-(u+v)*19;
  im.data[k]=h+25+heat*262;im.data[k+1]=h+heat**2*120;im.data[k+2]=h+6-heat*22;im.data[k+3]=255;
 }
 g.putImageData(im,0,0);
 const result={tile,size:6.6+7*r(),spin:(r()-.5)*9,reach:25+r()*64};
 bombs.set(p,result);return result;
}
function squall(c,data,t,f){
 const {cx,cy,mist}=data,angle=Math.atan2(300-cy,300-cx);
 c.save();c.translate(cx,cy);c.rotate(angle);
 for(let j=0;j<3;j++){
  for(let i=0;i<8;i++){
   const phase=i*17+j*43;
   const x=(t*(46+17*j)+i*139+j*251)%1112-180;
   const y=(j-1)*(.5*x+54)+sin(phase+t*.43)*72;
   const w=420+105*cos(phase),h=225+64*sin(phase+1);
   c.save();c.translate(x,y);c.rotate(.32*sin(t*.39+phase));
   c.globalAlpha=f*.92*smooth((932-x)/170);
   c.drawImage(mist,-w*.5,-h*.5,w,h);c.restore();
  }
 }
 c.restore();
}
export function eruptionFX(c,b){
 const e=b.eruption,data=cache.get(b);
 if(!e||!data)return;
 const {cx,cy,mist}=data,t=b.time,left=e.impact-t;
 c.save();c.translate(EDGE,EDGE);c.beginPath();c.rect(0,0,600,600);c.clip();
 if(b.ashStorm){
  const f=smooth(-left/1.1)*smooth((e.end-t)/1.4);
  squall(c,data,t,f);
 }
 if(e.rocks && left>0){
  c.globalAlpha=.55+.34*sin(t*10);shade(c,cx,cy,196,196,'#ffad42ee');
 }
 for(const p of e.targets||[]){
  const x=p.x*CELL,y=p.y*CELL;
  if(left>0){
   const u=clamp(1-left/2.1);
   if(!u)continue;
   const {tile,size,spin,reach}=ejecta(p);
   const a=cx+Math.sign(300-cx)*abs(cos(p.angle))*reach,d=cy+Math.sign(300-cy)*abs(sin(p.angle))*reach;
   const w=size*(.94+.43*sin(u*PI)),arc=260+size*6;
   c.save();c.lineCap='round';
   for(let j=0;j<6;j++){
    let lastX,lastY;
    for(let k=0;k<=23;k++){
     const z=k/23,v=max(0,u-z*(j===0?.18:.08+.065*sin(j+2)));
     const px=a+(x-a)*v+z*w*1.02*sin(j*5+z*6-t*11);
     const py=d+(y-d)*v-arc*v*(1-v)+z*w*1.14*cos(j*4+z*9+t*9);
     if(k&&v>0){
      c.globalAlpha=(1-z)**.8*(j===0?.18:.86);
      line(c,j===0?'#ef3707':z>.55?'#ff4c07':j%2?'#ff9316':'#ffed92',w*(j===0?1.46:.57)*(1-z)*(.8+.36*sin(j*7+z*17-t*21))+.2,lastX,lastY,px,py);
     }
     lastX=px;lastY=py;
    }
   }
   c.globalAlpha=1;c.translate(a+(x-a)*u,d+(y-d)*u-arc*u*(1-u));
   shade(c,0,0,w*2.4,w*2.4,'#ff5900fa');
   c.rotate(p.angle+u*spin);c.drawImage(tile,-w*1.33,-w*1.33,w*2.66,w*2.66);c.restore();
  }else if(left>-.85){
   c.globalAlpha=1+left/.85;shade(c,x,y,57,57,'#ffbf52ff');
   for(let j=0;j<15;j++)shade(c,x-49*left*cos(j*2.4),y-49*left*sin(j*2.4),7,7,'#ff7325ff');
  }
 }
 c.restore();
}
