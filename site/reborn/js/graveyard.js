import {Model} from './models.js';
import {hash,noise} from './sea.js';
import {CELL,EDGE} from './terrain.js';
import {SIZE} from './field.js';

const mid=x=>(x+.5)*CELL;
const ink='#11131e', pale='#b3bdc0';
function glow(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;
  c.fillRect(x-r,y-r,r*2,r*2);
}

function orient(c,line) {
  const [[x,y],[u,v]]=line;
  c.translate(mid(x),mid(y));
  c.rotate(Math.atan2(x-u,v-y));
  c.translate(0,-CELL/2);
}

export function paintCemetery(c,b,architecture=c) {
  c.save();
  c.translate(EDGE,EDGE);
  const size=SIZE*CELL, seed=b.cemetery.seed;
  let serial=0;
  const rnd=()=>hash(serial++,12,seed);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
  function line(col,w,...p){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    c.stroke();
  }
  function shape(col,...p){
    c.fillStyle=col;c.beginPath();
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    c.closePath();c.fill();
  }
  function fade(y,h,a,z){
    const g=c.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,a);g.addColorStop(1,z);return g;
  }
  function stone(x,y,w,h,light='#818b99',dark='#383947'){
    box(x,y,w,h+1,ink);
    box(x+.4,y,w-.9,h-.4,fade(y,h,light,dark));
    box(x+.4,y,w-1,.63,'#e0ebe582');
    box(x+.5,y,.6,h-.4,'#c9dfe450');
  }
  c.beginPath();c.rect(0,0,size,size);c.clip();
  const canvas=document.createElement('canvas'), n=Math.round(size*c.getTransform().a);
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d'), image=ctx.createImageData(n,n);
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i*size/n,y=j*size/n;
    const m=noise(x/39,y/39,seed)*.6+noise(x/11,y/11,seed+1)*.4;
    const z=noise(x/91,y/91,seed+5);
    const light=(.42+z*1.14)*(.74+.26*Math.min(1,x/48,(600-x)/48,y/48,(600-y)/48));
    const l=noise(x/4,y/4,seed)*24+noise(x/1.7,y/1.7,seed)*22+hash(i,j,seed)*23;
    const g=Math.min(1,Math.max(0,(m-.26)*2.5));
    image.data[k++]=(l+4+g*21)*light*.89;
    image.data[k++]=(l+12+g*55)*light*.86;
    image.data[k++]=(l+43-g*13)*light*.9;
    image.data[k++]=255;
  }
  ctx.putImageData(image,0,0);c.drawImage(canvas,0,0,size,size);
  for(let i=0;i<12500;i++){
    const x=rnd()*size,y=rnd()*size;
    const col=pick(['#947e7255','#282034aa','#0e16288a','#b5ad775c','#65566866']);
    for(let j=0;j<3;j++)line(col,.35+rnd()*.55,x+j,y,x+j+rnd()*3-1,y-rnd()*3.3);
  }
  for(let i=0;i<=size;i+=CELL){
    box(i,0,.65,size,'#b4c9d824');box(0,i,size,.65,'#b4c9d824');
  }

  const paved=b.road.filter(([x,y])=>b.tiles[y*SIZE+x]!=='tunnel');
  const roads=new Set(paved.map(([x,y])=>y*SIZE+x));
  const path=new Path2D();
  for(const cells of b.lines){
    cells.filter(([x,y])=>b.tiles[y*SIZE+x]!=='tunnel').forEach(([x,y],i)=>i?path.lineTo(mid(x),mid(y)):path.moveTo(mid(x),mid(y)));
  }
  c.save();c.lineJoin='round';c.lineCap='square';
  for(const [w,col] of [[38,'#0a0b171f'],[34,'#10151b52'],[30,'#11141b'],[28,'#ccaf7d'],[27,'#716150'],[23,'#35323d']]){
    c.lineWidth=w;c.strokeStyle=col;c.stroke(path);
  }
  c.beginPath();
  for(const [x,y] of paved){
    const u=mid(x),v=mid(y);
    c.rect(u-11.5,v-11.5,23,23);
    if(roads.has(y*SIZE+x+1))c.rect(u,v-11.5,CELL,23);
    if(roads.has((y+1)*SIZE+x))c.rect(u-11.5,v,23,CELL);
  }
  c.clip();
  for(let y=0;y<size;y+=6)for(let x=-rnd()*11;x<size;){
    const w=7+rnd()*8,h=5.4+rnd()*.4,t=x+w-.45;
    if (roads.has(Math.floor(y/CELL)*SIZE+Math.floor(x/CELL)) || roads.has(Math.floor(y/CELL)*SIZE+Math.floor((x+w)/CELL))){
      const shade=pick(['#a28d79','#b19f8a','#c0b29a','#948f89','#bab09d','#998575']);
      shape(shade,x+1,y,t-1,y,t,y+1,t-.1,y+h-.7,t-1,y+h,x+.6,y+h,x,y+h-1,x,y+1);
      line('#eee5ce8f',.56,x+.6,y+h-1,x+.6,y+1,x+1.2,y+.43,t-1,y+.43);
      line('#31263866',.8,x+1,y+h-.35,t-.8,y+h-.35,t-.4,y+1);
      if(rnd()<.17)line('#433e447a',.55,x+4,y,x+3,y+2,x+5,y+3,x+4,y+h);
      for(let j=0;j<8;j++)box(x+rnd()*w,y+rnd()*h,rnd()*2,.6,j%2?'#372f432e':'#f5e9c330');
    }
    x+=w;
  }
  for(let i=0;i<760;i++){
    const x=rnd()*600,y=rnd()*600;
    glow(c,x,y,5+rnd()*27,pick(['#24132753','#41342646','#fff1c043','#fce9c052']));
  }
  c.restore();
  for(const [x,y] of paved)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(roads.has((y+dy)*SIZE+x+dx))continue;
    c.save();c.translate(mid(x),mid(y));c.rotate(Math.atan2(-dx,dy));
    for(let i=-12;i<=12;i+=6){
      box(i,11.5,.65,2.6,ink);box(i+.65,11.6,.5,2,'#d6ccafaa');
      for(let j=0;j<3;j++)box(i+rnd()*5,13+rnd()*3,1+rnd()*2,1,pick(['#87905f','#323843','#696547']));
    }
    c.restore();
  }

  function ring(x,y,r,col,w){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
  }
  function seal(x,y,r){
    c.save();c.translate(x,y);
    ring(0,1,r*.5,'#231d23',r);
    ring(0,0,r-1.2,'#4a4244',2.4);
    ring(0,-.45,r-.55,'#c1ae90',.9);
    ring(0,0,r-2.2,'#211e28',1.5);
    const bore=r-2.6;
    c.save();c.beginPath();c.arc(0,0,bore,0,Math.PI*2);c.clip();
    box(-r,-r,r*2,r*2,fade(-r,2*r,'#060712','#282433'));
    for(let j=-8;j<=8;j+=4){
      line('#090715',2.6,j+.7,-r,j+.7,r);
      line('#514e51',2.2,j,-r,j,r);
      line('#b8ad96',.72,j-.65,-r,j-.65,r);
    }
    for(const j of [-4,3]){
      line('#18141d',2.6,-r,j+1,r,j+1);
      line('#686161',2,-r,j,r,j);
      line('#d4c3a5',.65,-r,j-.65,r,j-.65);
    }
    c.restore();
    ring(0,.55,bore,'#857563',.65);
    for(let i=0;i<8;i++){
      c.rotate(Math.PI/4);
      box(-.65,-r+.75,1.3,1.35,'#27222a');box(-.5,-r+.75,.9,.62,'#ebd2a5');
    }
    c.restore();
  }

  for(const [x,y] of paved){
    const id=y*SIZE+x;
    if([1,-1,20,-20].filter(k=>roads.has(id+k)).length>2)seal(mid(x),mid(y),11.5);
  }
  function leaf(x,y,s,col){
    shape(col,x-s,y,x+s*.3,y-s*.82,x+s,y-s*.35,x+.2*s,y+.5*s);
  }
  
  function undergrowth(){
    for(let j=0;j<275;j++){
      const x=rnd()*600,y=rnd()*600;
      if(roads.has(Math.floor(y/30)*20+Math.floor(x/30)))continue;
      glow(c,x,y,12+rnd()*18,'#17142371');
      for(let k=0;k<44;k++){
        const u=x+rnd()*18-9,v=y+rnd()*14-7;
        const h=rnd()*4;
        line(pick(['#2a2930','#55513b','#575237','#796743']),.76,u,v,u+1.7,v-h);
        if(k%3===0)leaf(u,v-h,rnd()*1.7,pick(['#92814c','#af773d','#655734','#493635','#cfac67']));
      }
    }
    const keep=serial;
    for(let i=0;i<130;i++){
      const u=rnd()*size,v=rnd()*size;
      const j=Math.floor(v/30)*20+Math.floor(u/30);
      if(roads.has(j)||b.tiles[j])continue;
      for(let k=0;k<18;k++){
        const X=u+rnd()*12-6,Y=v+rnd()*8-4;
        leaf(X,Y,.6+rnd()*.9,pick(['#7b913d','#97a946','#a2b34c','#d2c55a','#506333']));
        if(k%6===0)box(X,Y-1,1.15,1.2,'#ffda88');
      }
    }
    for(let j=0;j<400;j++)if(b.tiles[j]==='grave'||b.tiles[j]==='rail'){
      const x=mid(j%20),y=mid(Math.floor(j/20));
      glow(c,x+4,y+7,24,'#0a0b22d0');
      for(let i=0;i<18;i++)leaf(x+randOffset(),y+8+rnd()*8,.6+rnd(),pick(['#383c37','#6c7d34','#55472c']));
    }
    function randOffset(){return rnd()*28-14;}
    for(const lane of b.lines){
      c.save();orient(c,lane);
      glow(c,0,32,53,'#4be7be4f');c.restore();
    }
    serial=keep;
  }

  function rock(x,y,w,h,warm=false){
    stone(x,y,w,h,warm?'#ac9885':'#9296a3',warm?'#493837':'#3e3d50');
    for(let j=0;j<w*h/7;j++)box(x+rnd()*(w-1),y+rnd()*h,rnd()*1.6,.65,j%2?'#13112469':'#f3ebde45');
  }
  function ivy(x,y,n){
    for(let j=0;j<n;j++)leaf(x+rnd()*5-2.5,y+rnd()*5-2,1.3,pick(['#45492b','#8f8141','#616139','#ab5823','#a69047']));
  }

  undergrowth();
  c.restore();
  c=architecture;
  c.save();c.translate(EDGE,EDGE);
  c.beginPath();c.rect(0,0,size,size);c.clip();
  serial+=6*320*4;
  b.lines.forEach((lane,i)=>{
    c.save();orient(c,lane);
    const v=b.cemetery.styles[i],w=[37,40,35,39,36][v],warm=v===1||v===4;
    for(const side of [-1,1]){
      c.save();c.translate(side*25,25);c.scale(1,.42);glow(c,0,0,16,'#110912ce');c.restore();
    }
    for(let j=3;j>=0;j--){
      const r=16+j*1.4;
      rock(-r,24+j*2.7,2*r,3,warm);
      line('#cdc2aa',.55,-r,24+j*2.7,r,24+j*2.7);
    }
    box(-18,0,36,22,'#191621');
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      if(v===0||v===3){
        for(let j=0;j<6;j++){
          const extent=18+Math.sqrt(500-13*j*j);
          rock(17,j*4,extent-17,4,v===3);
          shape('#302a377d',extent-6,j*4,extent,j*4,extent-1,j*4+4,extent-7,j*4+4);
        }
        if(v===0)for(let j=0;j<4;j++)rock(30+j,1+j*4,5,4);
      }else if(v===2){
        for(let j=0;j<34;j++){
          const x=19+rnd()*15,y=rnd()*(26-(x-19)*.65);
          c.save();c.translate(x,y);c.rotate(rnd()*2);
          shape(fade(-5,9,'#a8a496','#33303a'),-6,0,-3,-5,3,-4,6,0,4,4,-4,4);
          c.restore();
        }
      }else{
        for(let j=0;j<6;j++)rock(17,j*4,w-17-j*2,4,warm);
        if(v===1)for(let j=0;j<3;j++)rock(30+j*3,0,4,20-j*5,true);
        else for(let j=0;j<3;j++)rock(27+j*4,0,5,23-j*6);
      }
      c.restore();
    }
    box(-18,3,36,22,fade(4,21,'#03030b','#171421'));
    shape(fade(17,9,'#161624','#686371'),-11,17,11,17,18,25,-18,25);
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      shape('#353341',11,4,18,5,18,25,11,17);
      for(let k=0;k<4;k++)line('#171421',.7,11,6+k*3,18,7+k*5);
      shape('#302124',10,5,15,6,15,22,10,18);
      for(let k=0;k<3;k++)line('#8c714e',.9,10,7+k*5,15,8+k*6);
      box(10,7,.8,11,'#947753');
      const col=v===1?22:21;
      rock(col-3,3,7,22,warm);
      box(col+1,6,2,17,'#17172489');rock(col-5,22,11,5,warm);
      if(v===1){rock(29,1,5,19,true);rock(28,18,7,4,true);}
      if(v===4)for(let j=0;j<4;j++)rock(25,5+j*5,7,5,warm);
      rock(24,17,6,4,true);glow(c,27,15,13,'#63f4d77c');
      ivy(w-10,23,13);ivy(22,27,6);
      c.restore();
    }
    if(v===0||v===2){
      serial+=13;
      const arch=(rx,ry,a)=>[rx*Math.cos(a),12+ry*Math.sin(a)];
      const count=13;
      for(let k=0;k<count;k++){
        const a=Math.PI+k*Math.PI/count+.009,d=Math.PI+(k+1)*Math.PI/count-.009;
        const outer=k===6?14:12;
        const block=new Path2D();
        block.ellipse(0,12,23,outer,0,a,d);
        block.ellipse(0,12,16,8,0,d,a,true);
        block.closePath();
        c.fillStyle=fade(0,14,k===6?'#e2cf9b':'#bab7b1','#5a5969');c.fill(block);
        c.strokeStyle='#282431';c.lineWidth=.55;c.stroke(block);
        line('#d8d2c7',.55,...arch(22,outer-.6,a),...arch(22,outer-.6,d));
      }
      for(const side of [-1,1])rock(side*19.5-4,12,8,2.5);
      if(v===0)for(const x of [-32,32])rock(x-6,-2,12,9);
    }else{
      if(v===4){
        for(let j=-3;j<=3;j++)rock(j*10-5,-3,10,6+Math.abs(j)*2,true);
      }else rock(-w,-3,w*2,9,warm);
      if(v===3)for(let x=-32;x<=32;x+=5)box(x,2,2,3,'#272438');
      rock(-w-1,-3,w*2+2,5,warm);
      rock(-4,-1,8,9,true);box(-2,2,4,1,ink);box(-.5,0,1,6,ink);
    }
    for(let j=0;j<3;j++){
      const w=10+j*2;line('#91888291',.65,-w,19+j*2,w,19+j*2);
    }
    if(v===2)for(let j=0;j<15;j++)ivy(-34+rnd()*15,rnd()*12,7);
    c.restore();
  });

  c.restore();
}

export function paintAir(c,b){
  const t=b.time;
  c.save();c.translate(EDGE,EDGE);

  webs(c,b);
  for(const lane of b.lines){
    c.save();orient(c,lane);
    for(const side of [-1,1]){
    const x=side*27, h=6+1.5*Math.sin(t*9+x)+Math.sin(t*14+x);
    glow(c,x,15,20+h,'#19ffd54d');glow(c,x,15,h*2,'#38fddba0');
    c.fillStyle='#b7fff8';c.beginPath();c.moveTo(x,18-h);
    c.bezierCurveTo(x-6,20,x+5,21,x,18-h);c.fill();
  }
  c.restore();
  }
  for(const [i,f] of b.branches.entries()){
    const [x,y]=i===3?f.cells[f.link.at]:b.path[f.merge];
    c.save();c.translate(mid(x)+Math.sin(t*.36+i)*14,mid(y)+Math.cos(t*.4+i)*6);
    c.scale(1,.54);glow(c,0,0,68,'#93c5d01d');c.restore();
  }
  for(let i=0;i<28;i++){
    const phase=(t*.09+hash(i,12,b.cemetery.seed))%1;
    const x=hash(i,14,b.cemetery.seed)*600+phase*34+9*Math.cos(i+t*1.4);
    const y=hash(i,13,b.cemetery.seed)*600+phase*76;
    c.save();c.translate(x,y);c.rotate(i+t*2);
    c.globalAlpha=Math.sin(phase*Math.PI)*.85;
    c.fillStyle=i%2?'#ffb332':'#d4652c';
    c.fillRect(-1.8,-.7,3.6,1.6*Math.cos(i+t*3));c.restore();
  }
  for(let i=0;i<12;i++){
    const x=hash(i,1,b.cemetery.seed)*600+6*Math.sin(t+i),y=hash(i,2,b.cemetery.seed)*590+6*Math.cos(i+t*.8);
    c.globalAlpha=.35+.3*Math.sin(i+t*1.3);
    glow(c,x,y,7,'#8bffde9a');c.fillStyle='#bdffec';c.fillRect(x,y,1.5,1.5);
  }
  c.restore();
}

const sceneCache=new WeakMap();
export function scenery(b,mask=null){
  if(!mask&&sceneCache.has(b))return sceneCache.get(b);
  const rows=[];
  const cap='#aaa9a1',slate='#636574',base='#393847',gold='#bc8d51',rust='#825034';
  function make(x,y,n,draw,angle=0,rail=false){
    const width=n*CELL,k=n>1?2:3,m=new Model(width*k,k,0,0);
    m.fieldDetail=true;
    let layer=0,seq=0;
    const rand=()=>hash(++seq,x+y*SIZE,b.cemetery.seed);
    const co=Math.round(Math.cos(angle)),si=Math.round(Math.sin(angle));
    const rot=([u,v])=>[co*u-si*v,si*u+co*v];
    const project=([u,v])=>[u,rail?v:.88*v-1.85];
    const screen=p=>project(rot(p));
    const surface=(p,color,normal=[0,0,1])=>m.sheet(p.map(project),layer+=2,color,normal);
    const face=(p,color,normal)=>surface(p.map(rot),color,normal);
    function bar(x,y,u,v,r,color){
      layer+=2;m.limb(...screen([x,y]),layer,...screen([u,v]),layer,r,color,.22);
    }
    function disk(x,y,r,color){layer+=r+2;m.egg(...screen([x,y]),layer,r,r*(rail?1:.88),.64,color,.18);layer+=2;}
    function rect(x,y,w,h){return [[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]];}
    function slab(p,h,color,texture=true){
      const plan=p.map(rot),depth=Math.max(...plan.map(t=>t[1]))-Math.min(...plan.map(t=>t[1]));
      const drop=Math.min(5.5,Math.max(1.3,depth/4),h*.42);
      surface(plan.map(([u,v])=>[u,v+drop]),base,[0,1,.35]);
      for(let i=0;i<plan.length;i++){
        const [u,v]=plan[i],[a,b]=plan[(i+1)%plan.length];
        if(a>=u)continue;
        const wall=(top,bottom,col)=>surface([[u,v+top],[a,b+top],[a,b+bottom],[u,v+bottom]],col);
        wall(0,drop,'#383441');
        wall(.14,drop*.8,v===b?'#746860':'#514957');
        wall(0,.48,'#d2c6af');
        if(drop>2&&u-a>9&&v===b){
          for(const x of [a+2,u-2])surface(rect(x,v+drop*.48,.65,drop*.85),'#423635');
        }
      }
      surface(plan,color);
      if(texture){
        const [x0,y0]=p[0], [x1,y1]=p[2];
        if(p.length===4)for(let j=0;j<(x1-x0)*(y1-y0)/9;j++){
          const X=x0+rand()*(x1-x0-.9),Y=y0+rand()*(y1-y0-.6);
          face(rect(X+.4,Y+.25,.7,.4),rand()<.55?'#727079':'#b1aea4');
        }
      }
    }
    function stone(x,y,w,h,col=slate,ht=10){
      slab(rect(x,y,w,h),ht,col);
      bar(x-w/2+.4,y-h/2+.35,x+w/2-.4,y-h/2+.35,.35,'#d8d4bb');
      bar(x-w/2+.4,y-h/2,x-w/2+.4,y+h/2,.27,'#bbbcb1');
    }
    function corner(x,y,r){
      const w=r*.72;
      face([[x-r,y-r],[x+r,y-r],[x+w,y-w],[x-w,y-w]],'#d0c6b5');
      face([[x-r,y-r],[x-w,y-w],[x-w,y+w],[x-r,y+r]],'#b4ae9f');
      face([[x+r,y-r],[x+w,y-w],[x+w,y+w],[x+r,y+r]],'#5e5e69');
      face([[x-r,y+r],[x-w,y+w],[x+w,y+w],[x+r,y+r]],'#474857');
      face(rect(x,y,w*2,w*2),'#8b8990');
    }
    function ring(x,y,r,w,col){
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12,h=a+Math.PI/12;
        bar(x+r*Math.cos(a),y+r*Math.sin(a),x+r*Math.cos(h),y+r*Math.sin(h),w,col);
      }
    }
    draw({bar,disk,slab,stone,corner,face,rect,ring,rand});
    if(mask){
      const start=((y-CELL/2)*3)*SIDE+(x-CELL/2)*3;
      for(let j=0;j<PX;j++)for(let i=0;i<PX;i++){
        const a=(m.pad+j)*m.side+m.pad+i;
        if(m.c[a]||m.c[a-1]||m.c[a+1]||m.c[a-m.side]||m.c[a+m.side])mask[start+j*SIDE+i]=1;
      }
      return;
    }
    const image=m.paint();
    const isTomb=!rail&&b.tiles[Math.floor(y/CELL)*SIZE+Math.floor(x/CELL)]==='grave'
      && !b.cemetery.props.some(([a,z])=>mid(a)===x&&mid(z)===y);
    const votive=isTomb&&hash(x,y,b.cemetery.seed)<.56;
    rows.push({x,y:y+7,render(ctx,time=0){
      ctx.save();ctx.translate(EDGE+x,EDGE+y);
      ctx.fillStyle='#0b091842';ctx.beginPath();ctx.ellipse(0,3,width/2-1,n===1?11:6,0,0,Math.PI*2);ctx.fill();
      ctx.drawImage(image,(image.width-width*k)/2,(image.height-CELL*k)/2,width*k,CELL*k,-width/2,-CELL/2,width,rail?CELL:CELL-1);
      if(isTomb)burial(ctx,b,x,y,votive);
      ctx.restore();
    }});
  }
  for(const {style,cells} of b.cemetery.fences){
    cells.forEach(([x,y],i)=>{
      const dirs=[cells[i-1],cells[i+1]].filter(Boolean).map(([u,v])=>[u-x,v-y]);
      const pier=dirs.length===1||dirs[0][0]+dirs[1][0]!==0||dirs[0][1]+dirs[1][1]!==0;
      make(mid(x),mid(y),1,({slab,bar,face,rand})=>{
        const shade=['#737787','#806856','#797681','#565567','#968979'][style];
        const trim=['#aab1b4','#d1a573','#b4afaa','#c69e67','#d4c7aa'][style];
        const width=[4.2,5.1,5.6,4.6,5.4][style];
        const stroke=(p,q,w,col)=>bar(...p,...q,w,col);
        for(const [dx,dy] of dirs){
          const P=(a,h=0)=>[a*dx-h*dy,a*dy+h*dx];
          const rim=()=>width-1.4+rand()*2.4;
          slab([P(-1,-width),P(3,-rim()),P(7,-rim()),P(10,-rim()),P(13,-rim()),P(16,-width),
            P(16,width),P(12,rim()),P(8,rim()),P(5,rim()),P(-1,width)],11,shade,false);
          for(let j=0;j<2;j++){
            const a=j*8,h=width-1;
            face([P(a,-h+.9),P(a+2,-h),P(a+6,-h+.6),P(a+7.7,-h+1),P(a+7,h-1),
              P(a+5,h),P(a+1,h-.4),P(a,h-2)],j?shade:'#68616a');
            stroke(P(a,-h),P(a+1,h-.4),.43,'#332d36');
            stroke(P(a+1,-h),P(a+6,-h+.4),.46,trim);
          }
          if(style===1||style===4){
            stroke(P(-1,-1.2),P(16,-1.2),1.45,'#35282a');
            stroke(P(0,-1.7),P(16,-1.7),.6,'#ab7c50');
            stroke(P(0,1.7),P(16,1.7),1,'#432e2b');
            for(let a=3;a<16;a+=7)stroke(P(a,-3),P(a+1,3),.85,'#211d27');
          }else{
            for(const h of [-2,2])stroke(P(-1,h),P(16,h),.9,'#181926');
            for(let a=1;a<16;a+=5){
              stroke(P(a,-2),P(a+1,2),.7,'#212130');
              face([P(a-1,-.5),P(a+1,-2),P(a+2,.5),P(a,2)],style===3?gold:'#aaa59c');
            }
          }
        }
        if(pier){
          const R=()=>rand()*2-1;
          const pts=[[-8,-2],[-6+R(),-6],[-2,-7+R()],[0,-5+R()],[3,-7],[7+R(),-4],[6,0],
             [8,2],[5,5+R()],[1,6],[-3,5+R()],[-7,3]];
          slab(pts,14,shade,false);
          face([pts[0],pts[1],pts[2],pts[3],[-2,-2],[-5,1]],trim);
          face([[1,-2],pts[4],pts[5],pts[6],pts[7],pts[8],[3,3]],'#474351');
          face([[-5,1],[-1,-3],[4,-4],[3,2],[0,4],[-4,3]],shade);
          stroke([-6,-5],[-2,-6],.62,'#e2d3b7');
          stroke([0,-5],[-1,-1],.56,base);stroke([-1,-1],[2,1],.4,base);
          stroke([2,1],[1,4],.36,base);
          if(style===0||style===3){
            for(const sign of [-1,1]){
              stroke([0,-3],[sign*3,0],1,'#24202a');
              stroke([sign*3,0],[0,4],.92,'#24202a');
            }
            stroke([0,-4],[0,3],.73,gold);
          }
        }
        const side=rand()<.5?-1:1;
        for(let k=0;k<(pier?16:7);k++){
          const u=side*(2+rand()*5),v=rand()*7-2;
          face([[u-1,v],[u+.1,v-1],[u+1.3,v],[u,v+1.25]],['#393931','#727536','#939153','#994d29'][k%4]);
        }
      },0,true);
    });
  }

  if(mask)return;
  function grave(x,y,index){
    const v=index%9;
    const angle=((index*5+Math.floor(index/9)+b.cemetery.seed%4)%4)*Math.PI/2;
    make(x,y,1,({bar,disk,slab,stone,corner,face,rect,ring,rand})=>{
      function cross(u,z,l,col){
        bar(u,z-l*.83,u,z+l,1.6,base);bar(u-l*.62,z-l*.31,u+l*.62,z-l*.31,1.6,base);
        bar(u-.2,z-l*.83,u-.2,z+l,.89,col);bar(u-l*.62,z-l*.31-.2,u+l*.62,z-l*.31-.2,.89,col);
      }
      const bevel=[[-7,-11],[7,-11],[9,-8],[9,9],[7,11],[-7,11],[-9,9],[-9,-8]];
      if(v===0){
        slab(bevel,18,'#9a9796');stone(0,-8,19,4,cap);cross(0,1,7,'#eee0c4');
      }else if(v===1){
        const p=[[-5,-11],[5,-11],[10,-5],[6,11],[-6,11],[-10,-5]];
        slab(p,18,'#543734');face(p.map(([u,v])=>[u*.82,v*.89]),'#945940');
        for(const [u,z] of p)disk(u*.82,z*.82,.87,gold);
        cross(0,0,6,'#edc481');
      }else if(v===2){
        slab(rect(0,0,19,19),17,slate);corner(0,0,9);stone(0,0,13,13,cap);
        const p=rect(0,0,12,12);
        for(let j=0;j<4;j++)face([p[j],p[(j+1)%4],[0,0]],['#c5c2b4','#6a6770','#514e5e','#a9a596'][j]);
      }else if(v===3){
        ring(0,0,7,1.95,base);ring(0,-.7,7,1.35,'#b0a690');
        stone(0,0,5,22,cap,14);stone(0,-2,21,5,cap,10);
        disk(0,-2,2.6,base);disk(0,-2,1.55,gold);
      }else if(v===4){
        for(const u of [-5.7,5.7]){
          stone(u,0,10,19,'#827e86',17);stone(u,-8,10,4,cap);
          cross(u,1,4.5,'#ddd5bc');
        }
        stone(0,9,23,3,slate);
      }else if(v===5){
        slab(bevel,17,'#706e72');face(rect(0,0,14,18),'#211d23');
        slab([[-7,-9],[7,-9],[7,-3],[1,1],[-2,-3],[-7,0]],7,cap);
        slab([[-6,4],[-1,1],[2,5],[7,2],[7,9],[-6,9]],6,'#858287');
        for(let j=0;j<6;j++)disk(rand()*10-5,rand()*4-2,.67,'#574335');
      }else if(v===6){
        const arch=[[-9,10],[-9,-4]];
        for(let k=1;k<=12;k++)arch.push([-9*Math.cos(k*Math.PI/12),-4-7*Math.sin(k*Math.PI/12)]);
        arch.push([9,10]);slab(arch,18,'#c2a780');ring(0,-3,4,.95,'#754a31');
        disk(0,-3,1.8,base);
        for(let i=0;i<3;i++)bar(-5,3+i*2,5-i,3+i*2,.48,'#56423c');
      }else if(v===7){
        slab(rect(0,0,17,22),17,slate);face(rect(0,0,13,19),'#332729');
        stone(0,-9,21,4,cap);
        for(let j=0;j<32;j++)disk(rand()*10-5,rand()*14-6,rand()*1.4+.6,['#575836','#828346','#9d523c','#ce9d55'][j%4]);
      }else{
        const oct=Array.from({length:8},(_,i)=>[11*Math.cos(i*.785398),11*Math.sin(i*.785398)]);
        slab(oct,17,'#99938b');ring(0,0,8,.82,base);ring(0,0,6.6,.66,gold);
        cross(0,0,5,'#f1e2ba');
      }
      if(v%3===0){disk(9,7,2,base);disk(9,7,1.3,'#d08836');disk(9,7,.72,'#ffefb4');}
    },angle);
  }

  function landmark(x,y,v){
    make(x,y,1,({bar,disk,slab,stone,corner,face,rect,ring,rand})=>{
      if(v===3||v===6){
        stone(0,0,20,23,base,15);
        face(rect(0,11.75,19,3.1),'#9a8877');
        face(rect(0,11.75,6,3.1),'#352630');
        for(const x of [-7,7])face(rect(x,11.75,2.5,2.3),'#f1ac5e');
        const tiles=v===3?['#593636','#954835','#ba6348']:['#343346','#57596a','#717489'];
        for(const side of [-1,1]){
          for(let j=0;j<7;j++){
            const y=-11+j*3;
            face(rect(5.4*side,y+1.4,10.7,2.9),tiles[side<0?2:1],[side*.45,0,1]);
            bar(0,y,side*10,y,.32,tiles[0]);
            bar(side*(4+j%2*2),y,side*(4+j%2*2),y+3,.3,tiles[0]);
          }
        }
        bar(0,-11,0,10,1.25,tiles[0]);bar(-.25,-11,-.25,10,.53,gold);
        if(v===6){stone(0,0,11,11,base);corner(0,0,5);disk(0,0,2,gold);}
        else{bar(-4,0,4,0,.85,'#e9c890');bar(0,-3,0,6,.85,'#e9c890');}
      }else if(v===4){
        for(const x of [-8,8])bar(x,-7,x,8.8,1.6,base);face(rect(0,7.3,25,1.7),'#502e22');
        for(let j=-2;j<=2;j++){
          face(rect(0,j*2.65,25,2.4),j%2?rust:'#a26344');
          bar(-12,j*2.65-1,12,j*2.65-1,.24,'#e1a476');
        }
        for(const x of [-10,10])bar(x,-6,x,6,.85,base);
        bar(-13,-7,13,-7,1.3,'#613526');
      }else if(v===7){
        stone(0,0,20,19,slate,16);slab(rect(0,0,25,17),11,'#653424');
        for(const sign of [-1,1]){
          const page=[[0,-6],[sign*5,-8],[sign*11,-7],[sign*11,6],[sign*5,5],[0,7]];
          face(page,sign<0?'#e2ce9e':'#bca37e');
          for(let j=0;j<4;j++)bar(sign*2,-4+j*2,sign*9,-4.5+j*2,.38,'#725445');
        }
        bar(1,-5,1,9,.68,'#a12e28');
      }else if(v===8){
        for(let j=0;j<5;j++){
          const y=-8+4*j,u=j%2?1:-1;
          bar(-10+u,y,10+u,y,2.1,'#693923');
          bar(-9+u,y-.75,9+u,y-.75,.6,'#c28247');
          disk(10+u,y,1.7,'#b57940');
        }
        bar(-7,10,6,-6,1.25,base);bar(-7,9,6,-7,.85,'#ce944f');
        face([[2,-10],[8,-7],[10,-1],[4,-2]],'#c7cacf');bar(4,-2,10,-1,.6,'#535663');
      }else if(v===9){
        for(let j=0;j<45;j++)disk(rand()*15-7,rand()*17-8,1+rand()*2,j%2?'#603d2c':'#81543a');
        bar(-6,6,6,-7,1.3,base);bar(-6,5,6,-8,.85,'#d3995c');
        ring(7,-8,2.7,.88,'#ba9667');
        face([[-11,4],[-6,1],[-2,5],[-6,10],[-11,11]],'#a7adb6');bar(-10,10,-6,5,.6,'#e1d7c6');
      }else if(v===10){
        stone(0,0,20,21,'#787682',16);
        for(let j=0;j<32;j++){
          const a=j*Math.PI/16,u=7*Math.cos(a),z=7*Math.sin(a)-1;
          disk(u,z,2.2,j%2?'#324134':'#66743f');
          if(j%4===0)disk(u,z,1.55,j%8?'#f4dcac':'#ba3427');
        }
        face([[-1,5],[-6,11],[-2,10],[0,7],[3,11],[6,11],[1,5]],'#a52a2c');
      }else if(v===11){
        stone(-2,0,17,22,'#928a82',18);
        face(rect(-2,0,13,18),'#171420');
        slab([[1,-10],[13,-7],[9,11],[-3,8]],15,'#999990');
        bar(6,-6,4,6,1,base);bar(2,-3,9,-2,1,base);

      }else if(v===1){
        stone(-2,0,19,19);disk(-2,0,8,base);ring(-2,0,7,1.4,cap);
        disk(-2,0,5,'#968c7d');bar(-5,-5,-1,0,.65,base);bar(-1,0,-3,4,.5,base);
        stone(9,6,5,6,cap);
      }
    });
  }
  let id=0;
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    if(b.tiles[y*SIZE+x]!=='grave')continue;
    const v=b.cemetery.props.findIndex(([u,w])=>x===u&&y===w);
    if(v<0)grave(mid(x),mid(y),id++);
    else landmark(mid(x),mid(y),[1,3,4,6,7,8,9,10,11][v]);
  }
  for(const args of b.cemetery.vegetation)rows.push(planting(b,...args));
  sceneCache.set(b,rows);
  return rows;
}

function planting(b,x,y,kind,variant,span,mask=null){
  let physical;
  const c=mask?null:document.createElement('canvas');
  if(c)c.width=c.height=3*48*span;
  const g=c?c.getContext('2d'):null;
  if(g){g.scale(3*span,3*span);g.translate(24,24);}
  let j=0;
  const rnd=()=>hash(x+SIZE*y,j++,b.cemetery.seed);
  const bush=kind==='bramble';
  const palette=[
    ['#291426','#57202b','#8e2920','#c04316','#ef731e','#ffb238','#ffdb68'],
    ['#111f26','#172f28','#24513c','#477134','#7f9d33','#c4bc40','#f1dc78'],
    ['#28102a','#551730','#8d1b30','#b32e27','#dd4b21','#fa8632','#ffc257'],
    ['#0a1724','#112b2c','#174136','#266049','#448469','#88a87f','#b0ce96'],
    ['#271729','#55292b','#814120','#ac5b1f','#ce8b29','#ffc94c','#ffe28b'],
    ['#201734','#45223c','#6d2b44','#953448','#c34a43','#ed7855','#ffc078']
  ][variant];
  function stroke(a,h,u,v,w,col){
    physical.line(a,h,u,v,w);
    if(!g)return;
    g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(a,h);g.lineTo(u,v);g.stroke();
  }
  function blade(u,v,s,angle,col){
    const X=s*Math.cos(angle),Y=s*Math.sin(angle);
    physical.polygon([u-X,v-Y,u-Y*.48,v+X*.48,u+X,v+Y,u+Y*.64,v-X*.64]);
    if(!g)return;
    g.fillStyle=col;g.beginPath();g.moveTo(u-X,v-Y);
    g.lineTo(u-Y*.48,v+X*.48);g.lineTo(u+X,v+Y);
    g.lineTo(u+Y*.64,v-X*.64);g.fill();
  }
  const twig=(x,y,u,v,w)=>{
    const a=(x+u)*.5+2*rnd()-1,b=(y+v)*.5+2*rnd()-1;
    stroke(x,y,a,b,w,'#291722');stroke(a,b,u,v,w*.68,'#2d2021');
    stroke(x-.28,y-.25,a-.28,b-.25,w*.36,'#926343');
    stroke(a-.28,b-.25,u-.17,v,w*.22,'#bc8651');
  };
  const wind=rnd()*.6-.3;
  const flip=rnd()<.5?-1:1;
  physical=foliageMask(span,wind,flip);
  if(g){g.rotate(wind);g.scale(flip,1);}
  if(g)glow(g,0,1,14,'#090817f0');
  function tuft(x,y,r,style,angle=0,brightness=0){
    const count=Math.round((bush?4.4:6)*r*r);
    if(g)glow(g,x+.5,y+1,r*1.32,'#0d071ae0');
    for(let k=0;k<count;k++){
      const a=rnd()*6.283,d=Math.sqrt(rnd()),dx=d*Math.cos(a),dy=d*Math.sin(a);
      const light=2.45+1.98*rnd()-dx*1.24-dy*2.17-d*.53-(x+y)*.083+brightness;
      const col=palette[Math.max(0,Math.min(6,Math.floor(light)))];
      const X=x+dx*r,Y=y+dy*r*.92,l=.45+rnd()*(bush?1.28:1.05);
      if(style===1){
        physical.oval(X,Y,l,a);
        if(!g)continue;
        g.fillStyle=col;g.beginPath();g.ellipse(X,Y,l,l*.73,a,0,Math.PI*2);g.fill();
      }else if(style===2){
        const b=angle+rnd()*.82-.41;
        stroke(X,Y,X+l*1.42*Math.cos(b),Y+l*1.42*Math.sin(b),.42+rnd()*.4,col);
      }else if(style===3){
        blade(X,Y,l*1.25,a,col);blade(X,Y,l*.9,a+1.2,col);
      }else blade(X,Y,l,angle+rnd()*.85,col);
    }
  }
  function berries(x,y,col){
    for(let i=0;i<5;i++){
      const X=x+rnd()*3-1.5,Y=y+rnd()*3-1.5;
      blade(X,Y+.42,1.1,.1,'#391b2b');blade(X,Y,1,.1,col);
      blade(X-.25,Y-.32,.45,.1,'#ffe6ad');
    }
  }
  function spray(a,r,x,y,width){
    const u=x+Math.cos(a)*r,v=y+Math.sin(a)*r;
    twig(x,y,u,v,width);
    for(let j=0;j<13;j++){
      const d=(j+1)/14,h=a+(j%2?1:-1)*(.7+rnd()*.45);
      blade(x+(u-x)*d+Math.cos(h),y+(v-y)*d+Math.sin(h),1.2+rnd(),h,palette[1+Math.floor(2*d+3*rnd())]);
    }
  }
  if(bush){
    if(variant===0||variant===3){
      for(let j=0;j<18;j++){
        const a=j*2.4,d=13-j*.43+rnd();
        if(!variant)spray(a,d,0,0,1.1);
        else{
          twig(0,1,Math.cos(a)*d,Math.sin(a)*d,1.4);
          for(let k=1;k<5;k++)tuft(Math.cos(a)*d*k/4,Math.sin(a)*d*k/4,2.1,2,a);
        }
      }
      if(variant===3)for(let j=0;j<4;j++)berries(rnd()*16-8,rnd()*16-8,'#728eb1');
    }else{
      const beds=[
        [],[[-6,-6,6],[6,-4,6],[-6,5,6],[5,6,5],[1,0,5]],
        [[-7,4,6],[6,4,7],[1,-6,7]],
        [],[[-9,-6,4],[-8,4,5],[0,7,5],[8,4,4],[7,-6,6],[-1,-3,6]],
        [[-6,-7,5],[6,-6,5],[-6,6,6],[8,6,5],[1,0,7]]
      ][variant];
      for(const [x,y,r] of beds)twig(0,2,x,y,2);
      for(const [x,y,r] of beds){
        tuft(x,y,r+.6*rnd(),variant===4?0:variant===2?3:1,-.7);
        if(variant===1||variant===5)berries(x,y,variant===1?'#d03b23':'#f4bc84');
        if(variant===4)spray(Math.atan2(y,x),5,x,y,.75);
      }
    }
  }else{
    for(let j=-2;j<=2;j++)twig(0,5,j*4,13-Math.abs(j),1.4);
    twig(0,10,0,-5,3.6);
    if(variant===3){
      for(let tier=0;tier<4;tier++){
        const n=10-tier;
        for(let j=0;j<n;j++){
          const a=j*6.283/n+tier*.61,r=13-tier*3+rnd()*1.5;
          const u=r*Math.cos(a),v=r*Math.sin(a);
          twig(0,0,u,v,1.15);
          for(let k=5;k>=1;k--)tuft(u*k/5,v*k/5,3.1-k*.25,2,a,tier*.36-.85);
        }
      }
    }else if(variant===5){
      for(let j=0;j<11;j++){
        const a=j*2.4+rnd()*.51,d=5+rnd()*5,u=Math.cos(a)*d,v=Math.sin(a)*d-1;
        twig(0,4,u,v,1.85);
        for(let k=-1;k<=1;k++){
          const X=u+Math.cos(a+k)*5,Y=v+Math.sin(a+k)*5;
          twig(u,v,X,Y,.85);
          if(k!==1||j%2)tuft(X,Y,2.4+rnd()*1.75,0,a);
        }
      }
      tuft(-4,2,4,0,-.6);tuft(2,-4,5,3);tuft(1,-1,4,3);
    }else{
      const lobes=[
        [[-8,4,6],[7,5,6],[-9,-5,5],[8,-5,6],[0,-9,6],[0,1,7]],
        [[-5,6,7],[6,4,7],[-7,-4,7],[5,-6,8],[-1,-1,6]],
        [[-9,2,5],[2,7,6],[8,3,6],[9,-6,5],[-6,-7,7],[2,-4,6]],
        [],[[-8,6,5],[7,6,5],[-7,-4,6],[6,-5,7],[0,-10,5],[0,1,6]]
      ][variant];
      for(const [x,y] of lobes)twig(0,6,x,y,2);
      for(const [x,y,r] of lobes){
        for(let k=0;k<6;k++){
          const a=k*2.4+wind,d=r*(.65-k*.09);
          tuft(x+d*Math.cos(a),y+d*Math.sin(a),r*(.53+rnd()*.18),
            [0,1,3,2,2][variant],variant===4?1.4:-.75,k*.18-.65);
        }
        if(variant===4)for(let k=0;k<8;k++){
          const X=x+rnd()*8-4;
          for(let h=0;h<rnd()*6+2;h++)blade(X+Math.sin(h*.6),y+h,1.05,1.3,palette[2+Math.floor(rnd()*4)]);
        }
      }
    }
  }
  const crop=physical.finish(mask,x,y);
  if(mask)return;
  const tile=document.createElement('canvas');
  tile.width=tile.height=CELL*span*3;
  tile.getContext('2d').drawImage(c,...crop,1,1,tile.width-2,tile.height-2);
  return {x:(x+span/2)*CELL,y:(y+span/2)*CELL+7,render(ctx){
    ctx.drawImage(tile,EDGE+x*CELL,EDGE+y*CELL,CELL*span,CELL*span);
  }};
}

const PX=CELL*3, SIDE=PX*SIZE;
const screens=new WeakMap();

function foliageMask(span,wind,flip){
  const k=3*span,n=k*48,s=Math.sin(wind),c=Math.cos(wind);
  const bits=new Uint8Array(n*n);
  let l=n,t=n,r=0,bottom=0;
  function polygon(vertices){
    let min=n,max=0;
    for(let i=0;i<vertices.length;i+=2){
      const u=vertices[i]*flip,v=vertices[i+1];
      const X=(24+c*u-s*v)*k,Y=(24+s*u+c*v)*k;
      vertices[i]=X;vertices[i+1]=Y;
      min=Math.min(min,Y);max=Math.max(max,Y);
    }
    for(let y=Math.max(0,Math.ceil(min-.5));y<Math.min(n,max-.5);y++){
      let a=n,b=-1;
      for(let i=0,j=vertices.length-2;i<vertices.length;j=i,i+=2){
        const y0=vertices[j+1],y1=vertices[i+1];
        if((y0>y+.5)===(y1>y+.5))continue;
        const x=vertices[j]+(vertices[i]-vertices[j])*(y+.5-y0)/(y1-y0);
        a=Math.min(a,x);b=Math.max(b,x);
      }
      const lo=Math.max(0,Math.ceil(a-.5)),hi=Math.min(n-1,Math.floor(b-.5));
      if(lo>hi)continue;
      bits.fill(1,y*n+lo,y*n+hi+1);
      l=Math.min(l,lo);r=Math.max(r,hi);t=Math.min(t,y);bottom=Math.max(bottom,y);
    }
  }
  function line(a,h,u,v,w){
    const R=w/(2*Math.max(.001,Math.hypot(u-a,v-h))),X=(v-h)*R,Y=(a-u)*R;
    polygon([a+X,h+Y,u+X,v+Y,u-X,v-Y,a-X,h-Y]);
  }
  function oval(x,y,r,a){
    const p=[],X=r*Math.cos(a),Y=r*Math.sin(a);
    for(let i=0;i<12;i++){
      const q=i*Math.PI/6,u=Math.cos(q),v=.73*Math.sin(q);
      p.push(x+u*X-v*Y,y+u*Y+v*X);
    }
    polygon(p);
  }
  function finish(mask,x,y){
    const w=span*PX,sw=r-l+5,sh=bottom-t+5;
    if(mask)for(let j=1;j<w-1;j++){
      const row=Math.floor(t-2+(j-.5)*sh/(w-2))*n,base=(y*PX+j)*SIDE+x*PX;
      for(let i=1;i<w-1;i++)mask[base+i]=bits[row+Math.floor(l-2+(i-.5)*sw/(w-2))];
    }
    return [l-2,t-2,sw,sh];
  }
  return {polygon,line,oval,finish};
}

function sightMask(b){
  let mask=screens.get(b);
  if(mask)return mask;
  mask=new Uint8Array(SIDE*SIDE);
  scenery(b,mask);
  for(const args of b.cemetery.vegetation)if(args[2]==='yew')planting(b,...args,mask);
  b.tiles.forEach((tile,i)=>{
    if(!b.solid[i]||tile==='rail'||tile==='yew')return;
    const start=(i%SIZE)*PX+Math.floor(i/SIZE)*PX*SIDE;
    for(let j=0;j<PX;j++)mask.fill(1,start+j*SIDE,start+j*SIDE+PX);
  });
  screens.set(b,mask);
  return mask;
}

export function sightFraction(b,x,y,u,v){
  const mask=sightMask(b);
  const dx=(u-x)*PX,dy=(v-y)*PX;
  x*=PX;y*=PX;
  let i=Math.floor(x),j=Math.floor(y);
  const sx=Math.sign(dx),sy=Math.sign(dy);
  const stepX=dx?1/Math.abs(dx):Infinity,stepY=dy?1/Math.abs(dy):Infinity;
  let tx=dx?((sx>0?i+1:i)-x)/dx:Infinity;
  let ty=dy?((sy>0?j+1:j)-y)/dy:Infinity;
  let f=0;
  while(f<1&&i>=0&&j>=0&&i<SIDE&&j<SIDE){
    if(mask[j*SIDE+i])return f;
    f=Math.min(tx,ty);
    if(tx===f){i+=sx;tx+=stepX;}
    if(ty===f){j+=sy;ty+=stepY;}
  }
  return 1;
}

import {burial,webs} from './spirits.js';
