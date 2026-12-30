import { CARDS } from './armies.js';
import { SPECIALS } from './specials.js';
import { shape } from './ability-shapes.js';

// How every main ability looks. Shapes are painted solid with a dark rim, so
// a dozen casts in one melee stay separate instead of adding up to white.
//
// e  emblem, m  material: the unit's own silhouette and debris. Follow-ups
//    reuse both, which keeps them recognisably from the same fighter.
// fly  what crosses the gap (or falls) during the wind-up. It lands as the
//    damage does. `from:'sky'` drops it on the target.
// mark  decal left under the troops: [type, size, 'self' | 'all' | undefined].
// hit  the strike itself.
const tau=Math.PI*2;
const clamp=n=>Math.max(0,Math.min(1,n));
const mix=(a,b,t)=>a+(b-a)*t;
const RIM='#17121cd9';
export const CAST_LIFE=1.05, LESSON_LIFE=.72, WINDUP=.4;
export const castLife=f=>f.lesson?LESSON_LIFE:CAST_LIFE;
// Stable per-particle variety without random flicker between frames.
const hash=n=>{const v=Math.sin(n*127.1+11.7)*43758.5453;return v-Math.floor(v);};

export const DEBRIS={
  steel:['spark','#ffe9b8'],iron:['plate','#8f98a8'],wood:['thorn','#8a5a33'],leaf:['leaf','#8ed155'],
  stone:['rock','#9c8d7e'],ice:['shard','#d6f4ff'],volt:['spark','#bdf6ff'],fire:['flame','#ff8a2e'],
  holy:['diamond','#fff2b5'],bone:['bone','#efe3c4'],blood:['drop','#c41a30'],feather:['feather','#fff8ea'],
  spirit:['ghost','#c5ffee'],web:['diamond','#f3eaff'],water:['drop','#7fd0ff'],venom:['drop','#b4ea3c'],
  pollen:['petal','#f3b3ff'],brass:['rivet','#ffbf57'],
};

// Soft light is stamped from one small cached sprite per color.
const sprites=new Map();
function sprite(color){
  if(sprites.has(color))return sprites.get(color);
  if(!globalThis.document)return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,color);g.addColorStop(.35,color+'99');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(0,0,64,64);
  sprites.set(color,canvas);
  return canvas;
}

function brush(c,s,ink,u,compact){
  const t=1-(1-u)**3,B={c,s,ink,u,t,compact};
  const at=(a,x,y)=>({x:a.x+x*s,y:a.y+y*s});
  const lerp=(a,b,k)=>({x:mix(a.x,b.x,k),y:mix(a.y,b.y,k)});
  const alpha=(k,f)=>{const old=c.globalAlpha;c.globalAlpha=old*clamp(k);f();c.globalAlpha=old;};
  function glow(a,r,k=.55,color=ink){
    const img=sprite(color);
    if(!img||k<=0)return;
    const size=r*s;
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=clamp(k);
    c.drawImage(img,a.x-size,a.y-size,2*size,2*size);c.restore();
  }
  function puff(a,r,k=.5,color='#5b5048'){
    const img=sprite(color);
    if(img)alpha(k,()=>c.drawImage(img,a.x-r*s,a.y-r*s*.8,2*r*s,1.6*r*s));
  }
  // One solid silhouette. `flat` lays it on the ground.
  function art(name,a,size,{fill=ink,turn=0,flip=1,flat=1,k=1,rim=RIM,wide=1}={}){
    const path=shape(name);
    if(!path||k<=0||size<=0)return;
    c.save();c.globalAlpha*=clamp(k);
    c.translate(a.x,a.y);c.scale(1,flat);c.rotate(turn);c.scale(size*s*flip*wide,size*s);
    if(rim){c.lineWidth=Math.min(.42,Math.max(.14,2.2/(size*s)));c.strokeStyle=rim;c.stroke(path);}
    c.fillStyle=fill;c.fill(path,'evenodd');c.restore();
  }
  function ring(a,r,w=.12,{color=ink,flat=.66,start=0,sweep=tau,k=1}={}){
    if(r<=0||k<=0)return;
    c.beginPath();c.ellipse(a.x,a.y,r*s,r*s*flat,0,start,start+sweep);
    alpha(k,()=>{
      c.lineWidth=Math.max(1.6,w*s*1.9);c.strokeStyle='#17121c70';c.stroke();
      c.lineWidth=Math.max(1,w*s);c.strokeStyle=color;c.stroke();
    });
  }
  function disc(a,r,k=.35,color=ink,flat=.66){
    c.beginPath();c.ellipse(a.x,a.y,Math.max(0,r*s),Math.max(0,r*s*flat),0,0,tau);
    alpha(k,()=>{c.fillStyle=color;c.fill();});
  }
  function line(points,w,color=ink){
    c.beginPath();c.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
    c.lineWidth=Math.max(.8,w*s);c.strokeStyle=color;c.stroke();
  }
  // Three passes: dark casing, color, hot core. The casing keeps two bolts
  // that cross each other readable.
  function bolt(a,b,w=1,seed=1,fork=true){
    const flick=Math.floor(u*7),n=7,points=[a];
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
    const sway=Math.min(len*.13,s*.75);
    for(let i=1;i<n;i++){
      const o=(hash(seed*31+i*7+flick*3)-.5)*2*sway;
      points.push({x:a.x+dx*i/n+nx*o,y:a.y+dy*i/n+ny*o});
    }
    points.push(b);
    const runs=[points];
    if(fork&&!compact)for(const i of [3,5]){
      const p=points[i],d=hash(seed+i)>.5?1:-1,q=at(p,nx/1*d*.7+dx/len*.5,ny*d*.7+dy/len*.5);
      runs.push([p,q,at(q,dx/len*.45-nx*d*.1,dy/len*.45)]);
    }
    const k=u<.12?1:Math.max(0,1-(u-.12)/.5)*(flick%2?.8:1);
    alpha(k,()=>{
      for(const [width,color] of [[.42,'#0e1530b0'],[.27,ink],[.11,'#ffffff']])
        runs.forEach((run,i)=>line(run,width*w*(i?.55:1),color));
    });
    glow(b,1.15*w,.75*k);
  }
  // A filled crescent that opens along its edge, then thins away.
  function slash(a,turn,r=1.4,{w=.34,color=ink,flip=1,edge='#fff6e4',flat=1}={}){
    const open=clamp(u/.16),fade=1-clamp((u-.3)/.45);
    if(fade<=0)return;
    c.save();c.globalAlpha*=fade;c.translate(a.x,a.y);c.scale(1,flat);c.rotate(turn);c.scale(r*s,r*s*flip);
    const from=-1.25,to=from+2.5*open,thick=w*(1-.55*clamp((u-.16)/.5));
    const crescent=(k,color)=>{
      c.beginPath();c.arc(0,0,1,from,to);
      c.arc(-thick*k*.9,0,Math.max(.05,1-thick*k*.35),to,from,true);c.closePath();c.fillStyle=color;c.fill();
    };
    c.beginPath();c.arc(0,0,1.03,from,to);c.lineWidth=.12;c.strokeStyle=RIM;c.stroke();
    crescent(1.5,color);crescent(.6,edge);
    c.restore();
  }
  function streak(a,b,w=.3,color=ink,k=1){
    const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1,x=-dy/l*w*s*.5,y=dx/l*w*s*.5;
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x+x,b.y+y);c.lineTo(b.x-x,b.y-y);c.closePath();
    alpha(k,()=>{c.fillStyle=color;c.fill();});
  }
  // Solid pieces thrown out from a hit. Gravity in units per life squared.
  function bits(a,n,spread,name,{color,size=.2,up=1.4,fall=2.6,seed=1,delay=0}={}){
    const v=clamp((u-delay)/(1-delay));
    if(v<=0)return;
    const count=compact?Math.ceil(n*.45):n;
    for(let i=0;i<count;i++){
      const h=hash(seed*17+i),g=hash(seed*29+i*3),angle=i*tau/count+h*1.3;
      const go=1-(1-v)**2,x=Math.cos(angle)*spread*(.45+.65*h)*go;
      const y=Math.sin(angle)*spread*.5*go-up*(.6+.7*g)*v*2+fall*v*v;
      art(name,at(a,x,y),size*(.7+.6*g)*(1-.35*v),{fill:color||ink,turn:angle+v*(h-.5)*9,k:(1-v)*2.4});
    }
  }
  // Pieces that lift off gently: motes, souls, embers, pollen.
  function rise(a,n,name,{color,size=.17,r=.8,h=2,seed=3,turn=false}={}){
    const count=compact?Math.ceil(n*.5):n;
    for(let i=0;i<count;i++){
      const o=hash(seed*13+i),v=clamp(u*1.5-o*.45);
      if(v<=0||v>=1)continue;
      const x=Math.cos(i*2.4)*r*(.5+.5*o)+Math.sin(v*6+i)*.12;
      art(name,at(a,x,.4-v*h),size*(1-.4*v),{fill:color||ink,turn:turn?v*5+i:Math.sin(v*5+i)*.3,k:Math.sin(v*Math.PI)*1.6});
    }
  }
  // Upright pieces that burst out of the ground.
  function spikes(a,n,r,name='shard',{color,size=.75,lean=.35,seed=5,gap=0}={}){
    const count=compact?Math.ceil(n*.6):n,grow=clamp((u-gap)/.13),sink=clamp((u-.68)/.32);
    if(grow<=0)return;
    const list=[];
    for(let i=0;i<count;i++){
      const angle=i*tau/count+hash(seed+i)*.7,d=r*(.55+.45*hash(seed*3+i));
      list.push([Math.cos(angle)*d,Math.sin(angle)*d*.6,.7+.5*hash(seed*7+i)]);
    }
    for(const [x,y,k] of list.sort((p,q)=>p[1]-q[1])){
      const h=size*k*grow*(1-sink*.6);
      art(name,at(a,x,y-h*.85),h,{fill:color||ink,turn:x/r*lean||0,k:1-sink,wide:.8});
    }
  }
  function pillar(a,w,h,color=ink,k=.8){
    const top=a.y-h*s,g=c.createLinearGradient(0,top,0,a.y);
    g.addColorStop(0,color+'00');g.addColorStop(.55,color+'88');g.addColorStop(1,'#fffbe6e0');
    const half=w*s*.5*(1-clamp((u-.4)/.6)*.75);
    c.save();c.globalAlpha*=k*(1-clamp((u-.5)/.5));c.fillStyle=g;
    c.fillRect(a.x-half,top,half*2,h*s);c.restore();
  }
  // Quick shot from one point to another after the strike, for chains.
  function dart(a,b,name,size=.5,{from=0,time=.18,arc=0,spin=0,color}={}){
    const v=clamp((u-from)/time);
    if(v<=0||v>=1)return;
    const pos=k=>{const p=lerp(a,b,k);p.y-=4*k*(1-k)*arc*s;return p;};
    const p=pos(v),o=pos(Math.max(0,v-.06)),d=pos(Math.min(1,v+.03));
    streak(pos(Math.max(0,v-.4)),p,size*.4,color||ink,.55);
    art(name,p,size,{fill:color||ink,turn:spin?v*spin:Math.atan2(d.y-o.y,d.x-o.x)});
  }
  // Snap-in scale for emblems: overshoot, then settle.
  const pop=(d=0)=>{const v=clamp((u-d)/.17);return v<=0?0:1+.34*Math.sin(v*Math.PI)*(1-v)-(1-v)**2;};
  const hold=(from=.62)=>1-clamp((u-from)/(1-from));
  return Object.assign(B,{at,lerp,alpha,glow,puff,art,ring,disc,line,bolt,slash,streak,bits,rise,spikes,pillar,dart,pop,hold});
}

const white='#fffaf0';
// Shared by the wards. The unit still supplies the emblem on the front.
const guard=(b,a,name,size=.95)=>{
  b.disc(a,1.05,.2*b.hold());b.art(name,b.at(a,0,-.15),size*b.pop(),{k:.86*b.hold()});
  b.ring(a,.95+.35*b.t,.09,{k:b.hold(.4)});
};
const R={
  // Alliance
  footman:{e:'shield',m:'steel',mark:['cracks',2.4],hit:({q,side},b)=>{
    b.glow(q,1.7,.8*b.hold(.1));b.art('shield',b.at(q,-side*(.7-.7*b.pop()),-.15),1.15*b.pop(),{k:b.hold(.45)});
    b.line([b.at(q,-.1,-1),b.at(q,.15,-.3),b.at(q,-.2,.1),b.at(q,.1,.8)],.1*b.hold(.4),'#5b3512');b.bits(q,9,1.9,'spark');}},
  archer:{e:'arrow',m:'feather',fly:{shape:'arrow',size:.75,arc:.9},hit:({p,foes},b)=>{
    foes.forEach((a,i)=>{if(i)b.dart(foes[0],a,'arrow',.62,{time:.13,arc:.35});
      b.art('arrow',b.at(a,-.35,-.25),.6,{turn:.55,k:(b.u>.12||!i)?b.hold(.5):0});b.bits(a,4,1,'feather',{size:.17,seed:i+1});});
    b.glow(foes[0]||p,1.2,.6*b.hold(.1));}},
  spearman:{e:'spear',m:'steel',mark:['cracks',2],hit:({p,q,aim,foes,side},b)=>{
    const end=b.at(q,Math.cos(aim)*1.6,Math.sin(aim)*1.6),v=clamp(b.u/.12);
    b.streak(p,b.lerp(p,end,v),.5,'#fff3ccaa',b.hold(.2));
    b.art('spear',b.lerp(p,end,.45+.35*v),2.1,{turn:aim,k:b.hold(.35)});foes.forEach((a,i)=>b.bits(a,5,1.1,'spark',{seed:i}));}},
  knight:{e:'lance',m:'holy',mark:['tracks',3.6],hit:({p,q,aim,foes},b)=>{
    for(const d of [-1,1])for(let i=0;i<3;i++)b.puff(b.at(b.lerp(p,q,i*.45),0,d*.4*i+.5),.7+b.t*.5,.4*b.hold(.2),'#b99c72');
    const tip=b.at(q,Math.cos(aim)*(.5+b.t),Math.sin(aim)*(.5+b.t));
    for(const d of [-1,1])b.streak(b.at(p,0,d*1.3),tip,.35,d>0?'#ffb23e':'#ffe59a',.85*b.hold(.3));
    b.art('lance',tip,1.5,{turn:aim,fill:'#fff1c2',k:b.hold(.3)});foes.forEach((a,i)=>b.bits(a,4,1.3,'hoof',{size:.17,color:'#d8a24b',seed:i}));}},
  priest:{e:'diamond',m:'holy',hit:({friends,q},b)=>{
    const a=friends[0]||q,k=b.hold();b.disc(a,1.25*b.pop(),.22*k,white,1);
    b.ring(a,1.3*b.pop(),.13,{flat:1,k});b.ring(b.at(a,0,.55),1.25*b.pop(),.1,{flat:.4,k});
    for(let i=0;i<3;i++)b.ring(a,1.3*b.pop(),.06,{flat:1,start:-2.6+i*.9+b.u,sweep:.45,color:white,k});
    b.art('diamond',b.at(a,0,-1.55),.42*b.pop(.1),{k,fill:white});b.rise(a,6,'diamond',{color:white});}},
  mage:{e:'spark',m:'fire',fly:{shape:'rock',size:.95,from:'sky',spin:5,fire:'#ff8a3c',color:'#7c5a52'},mark:['crater',5.2],hit:({g},b)=>{
    b.glow(g,4,1-b.u*2.2,'#ff9a48');b.glow(g,2.2,1-b.u*2.5,'#fff0c8');
    b.ring(g,.6+2.5*b.t,.32*(1-b.u),{color:'#ffd08a',k:b.hold(.3)});b.ring(g,.3+1.9*b.t,.16,{k:b.hold(.3)});
    for(let i=0;i<5;i++)b.puff(b.at(g,Math.cos(i*1.3)*1.4*b.t,-.4-b.t*(.6+i%2)),1.1,.42*b.hold(.3),'#54423c');
    b.bits(g,12,3,'rock',{color:'#a57554',size:.27,up:2.4,fall:3.4});b.bits(g,8,2.4,'flame',{color:'#ffae47',seed:4,up:2});}},
  ballista:{e:'quarrel',m:'wood',fly:{shape:'quarrel',size:1.25,arc:.5},mark:['cracks',3],hit:({q,aim},b)=>{
    const shake=Math.sin(b.u*70)*.1*(1-b.u)**3;b.glow(q,2,1-b.u*3);
    b.art('quarrel',b.at(q,-Math.cos(aim)*.7,-Math.sin(aim)*.7-.1),1.35,{turn:aim+shake,fill:'#ffd08c',k:b.hold(.7)});
    b.ring(q,.5+1.4*b.t,.2*(1-b.u),{flat:1,k:b.hold(.2)});b.bits(q,10,2,'thorn',{color:'#8b5a30',size:.24});}},
  gryphon:{e:'wing',m:'volt',mark:['scorch',3.4],hit:({foes,q},b)=>{
    foes.forEach((a,i)=>{const k=b.hold(.55);for(let j=-1;j<=1;j++){const x=j*.85;
      b.bolt(b.at(a,x*.75,-1.9),b.at(a,x,.75),.42,i*5+j,false);b.alpha(k*.8,()=>b.line([b.at(a,x*.75,-1.5),b.at(a,x,.7)],.08));}
      b.ring(b.at(a,0,-1.5),.7,.1,{k,flat:.45});b.ring(b.at(a,0,.72),1,.12,{k,flat:.45});});b.glow(q,2.4,.7-b.u*2);}},
  paladin:{e:'eye',m:'holy',mark:['rune',5,'self'],hit:({p,friends},b)=>{
    const sun=b.at(p,0,-1.5-b.t*.9),k=b.hold();b.glow(sun,3,.8*k);
    for(let i=0;i<12;i++){const a=i*tau/12+b.u*.5,r=i%2?1.55:2;b.streak(b.at(sun,Math.cos(a)*r*b.pop(),Math.sin(a)*r*b.pop()),b.at(sun,Math.cos(a)*.7,Math.sin(a)*.7),.3,'#ffc93f',k);}
    b.disc(sun,.86*b.pop(),k,'#ffd75e',1);b.disc(sun,.6*b.pop(),k,'#fff6cf',1);
    friends.forEach(a=>{b.pillar(b.at(a,0,.6),1.1,2.6,'#ffd75e',.55);b.rise(a,4,'diamond',{color:white});});}},
  engineer:{e:'cog',m:'brass',fly:{shape:'bomb',size:.5,arc:1.6,spin:7,color:'#4a4650'},mark:['scorch',3],hit:({q,foes},b)=>{
    b.glow(q,2.6,1-b.u*2.6,'#ffb347');b.puff(q,1.4+b.t,.5*b.hold(.2),'#6a5e58');b.bits(q,7,2.4,'cog',{size:.28,up:2,fall:3});
    b.bits(q,8,2.7,'rivet',{size:.2,seed:9,color:'#d9dde4'});foes.forEach(a=>b.art('plate',b.at(a,.5*b.t,-.4-b.t),.42,{turn:b.t*3,fill:'#b9bcc6',k:b.hold(.35)}));}},
  colossus:{e:'bomb',m:'iron',fly:{shape:'bomb',size:.72,arc:.35,spin:9,color:'#3b3a44',fire:'#ffb14d'},mark:['crater',6],hit:({p,q,aim},b)=>{
    const muzzle=b.at(p,Math.cos(aim)*1.6,Math.sin(aim)*1.6-.5);b.glow(muzzle,2,1-b.u*4,'#fff0c0');
    for(let i=0;i<4;i++)b.puff(b.at(muzzle,Math.cos(aim)*i*.6*b.t,-.3*i*b.t),1+b.t,.45*b.hold(.2),'#8d8780');
    b.glow(q,4.2,1-b.u*2);b.ring(q,.8+2.6*b.t,.36*(1-b.u),{k:b.hold(.3)});b.bits(q,14,3.4,'rock',{color:'#8f8073',size:.32,up:2.6,fall:3.6});b.bits(q,8,2.6,'flame',{seed:6});}},
  aurelia:{e:'eye',m:'feather',mark:['scorch',2],hit:({p,q,aim,foes},b)=>{
    const end=b.at(q,Math.cos(aim)*5,Math.sin(aim)*5),k=1-clamp((b.u-.15)/.4);
    for(const [w,col] of [[.62,'#ffb93a77'],[.36,'#ffe678'],[.14,'#ffffff']])b.alpha(k,()=>b.line([p,b.lerp(p,end,clamp(b.u/.08))],w*k,col));
    b.ring(p,.95,.12,{flat:1,start:aim-1.3,sweep:2.6,k:b.hold(.3)});foes.forEach((a,i)=>{b.art('spark',a,.95*b.pop(i*.04),{fill:white,turn:b.u*2,k:b.hold(.3)});b.bits(a,3,1,'feather',{seed:i,size:.2});});}},
  cassian:{e:'bell',m:'iron',mark:['cracks',4],hit:({q,side},b)=>{
    const swing=Math.sin(b.u*17)*.3*(1-b.u);b.art('bell',b.at(q,0,-.6),1.45*b.pop(),{turn:swing,k:.88*b.hold(.5)});
    b.art('hammer',b.at(q,-side*(1.7-.5*b.pop()),-.7),1.05,{turn:side*(1.9-1.2*b.pop()),fill:'#d8dbe2',k:b.hold(.35)});
    for(let i=0;i<3;i++)b.ring(q,.8+2.2*clamp(b.t-i*.18),.1,{k:b.hold(.3)});}},
  bryn:{e:'banner',m:'steel',mark:['tracks',2.6],hit:({p,q,aim,foes,friends,side},b)=>{
    const end=b.at(q,Math.cos(aim)*1.5,Math.sin(aim)*1.5),v=clamp(b.u/.13),pos=b.lerp(p,end,.35+.4*v);
    b.art('spear',pos,1.9,{turn:aim,fill:'#fff3cf',k:b.hold(.4)});
    for(let i=0;i<3;i++)b.art('leaf',b.at(pos,-Math.cos(aim)*(.6+i*.55),-Math.sin(aim)*(.6+i*.55)-.15+Math.sin(b.u*14+i)*.14),.5,{turn:aim,fill:i%2?'#c92e2e':'#ffcb53',k:b.hold(.4)});
    foes.forEach((a,i)=>b.bits(a,4,1.1,'spark',{seed:i}));friends.forEach(a=>b.art('banner',b.at(a,.2,-1.5),.75*b.pop(.12),{fill:'#d83a35',flip:side,k:b.hold()}));}},
  lucan:{e:'crook',m:'pollen',hit:({p,q,friends},b)=>{
    const a=friends[0]||p;b.art('crook',b.at(q,.2,-.6),1.35*b.pop(),{turn:-.35+b.t*.6,k:b.hold(.35)});b.glow(q,1.7,.8-b.u*2);
    for(let i=0;i<4;i++)b.dart(q,a,'diamond',.34-i*.05,{from:.14+i*.05,time:.3,arc:1.3,color:i%2?white:undefined});
    if(b.u>.38){b.glow(a,1.8,.8*b.hold(.4));b.rise(a,6,'petal',{color:'#fff0bd'});}}},
  // Hired camps
  hatchet:{e:'axe',m:'wood',fly:{shape:'axe',size:.6,arc:.7,spin:14,n:3},hit:({p,aim,foes},b)=>{
    b.slash(b.at(p,Math.cos(aim)*1.1,Math.sin(aim)*1.1),aim,1.5,{w:.3,color:'#ffb27a'});foes.forEach((a,i)=>{b.art('axe',b.at(a,.15,-.5),.7*b.pop(i*.03),{turn:.8+i,fill:'#d9dee6',k:b.hold(.45)});b.bits(a,5,1.2,'thorn',{seed:i,color:'#8a5a33'});});}},
  filcher:{e:'hand',m:'web',hit:({p,foes,friends},b)=>{
    foes.forEach((a,i)=>{b.ring(a,1.3*(1-.7*b.t),.14,{k:b.hold(.3),color:'#7fe6d8'});b.art('hand',b.at(a,0,-.9-b.t*.4),.7*b.pop(i*.04),{fill:'#c9fff3',k:b.hold(.4)});b.dart(a,p,'diamond',.3,{from:.12+i*.05,time:.3,arc:1.1});});
    friends.forEach(a=>b.ring(a,1*b.pop(.3),.12,{k:b.hold()}));}},
  nullmage:{e:'eye',m:'volt',mark:['rune',2.4,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{b.disc(b.at(a,0,-.2),1.15*(1-b.t*.75),.8*b.hold(.3),'#2a1648',1);b.ring(b.at(a,0,-.2),1.7*(1-b.t*.6),.16,{flat:1,k:b.hold(.35)});b.art('eye',b.at(a,0,-1.2),.75*b.pop(.05),{fill:'#e0d2ff',k:b.hold(.45)});b.bits(a,6,1.5,'spark',{seed:i+3});});}},
  powder:{e:'bomb',m:'stone',mark:['cracks',2.2],hit:({p,q,side},b)=>{
    for(let i=0;i<4;i++)b.puff(b.at(b.lerp(p,q,i/4),0,.5),.8+b.t*.5,.45*b.hold(.2),'#a98a68');b.art('spark',q,1.5*b.pop(),{fill:'#ffcf7a',turn:side*b.u,k:b.hold(.25)});b.ring(q,.6+1.6*b.t,.22*(1-b.u),{k:b.hold(.3)});b.bits(q,8,1.9,'rock',{color:'#97795d'});}},
  hurler:{e:'rock',m:'stone',fly:{shape:'rock',size:.75,from:'sky',n:3,spin:5,color:'#9c8d7e'},mark:['crater',2.6,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const g=b.at(a,0,.5);b.puff(g,1.2+b.t,.5*b.hold(.2),'#8c7b6a');b.ring(g,.5+1.4*b.t,.18*(1-b.u),{k:b.hold(.3)});b.bits(g,8,2.1,'rock',{seed:i+1,color:'#a08f7e',size:.3,up:2.2,fall:3.4});});}},
  brute:{e:'hoof',m:'fire',mark:['cracks',4.8,'self'],hit:({p,aim,foes},b)=>{
    for(let i=0;i<5;i++){const v=clamp(b.u*2.6-i*.18),r=1.2+i*1.7,a=b.at(p,Math.cos(aim)*r,Math.sin(aim)*r+.4);if(v>0)b.ring(a,(.6+i*.18)*(.6+.6*v),.26*(1-v),{k:1-v,start:aim-1.2,sweep:2.4});if(v>0)b.spikes(a,3,.5+i*.09,'rock',{seed:i,size:.45,color:'#b88a5e'});}
    foes.forEach((a,i)=>b.bits(a,4,1.5,'rock',{seed:i,color:'#d9a45e'}));}},
  mauler:{e:'paw',m:'fire',mark:['tracks',2],hit:({p,q,side},b)=>{
    for(let i=-1;i<=1;i++)b.slash(b.at(q,i*.42,i*.1),side>0?-.5:3.6,1.25,{w:.2,color:'#ff7466',edge:'#ffe1c4'});b.ring(b.at(p,0,.5),1.2*b.pop(.1),.14,{k:b.hold(),color:'#ff5a3c'});b.rise(p,6,'flame',{color:'#ff8d57'});b.bits(q,6,1.4,'drop',{color:'#b90f24'});}},
  totem:{e:'slab',m:'spirit',mark:['rune',3.4,'self'],hit:({p,foes},b)=>{
    b.art('slab',b.at(p,0,-1.1-.7*(1-b.pop())),1.15,{fill:'#7a5236',k:b.hold(.6)});b.art('eye',b.at(p,0,-1.2),.55*b.pop(.08),{fill:'#c9f6ff',k:b.hold(.6)});b.ring(b.at(p,0,.5),.7+3.4*b.t,.2*(1-b.u),{k:b.hold(.3)});
    foes.forEach((a,i)=>{b.ring(a,1.1,.12,{k:b.hold(.2)});b.bits(a,7,1.6,'shard',{seed:i,color:'#d6f8ff'});});}},
  gorger:{e:'jawBottom',m:'bone',mark:['cracks',2],hit:({p,q,side},b)=>{
    const gap=.8*(1-clamp(b.u/.12)),k=b.hold(.4);b.art('jawTop',b.at(q,0,-.35-gap),1.2,{flip:side,k,fill:'#f0e6cc'});b.art('jawBottom',b.at(q,0,.3+gap),1.2,{flip:side,k,fill:'#cbbf9e'});b.bits(q,8,1.7,'bone',{size:.26});
    for(let i=0;i<4;i++)b.dart(q,p,'drop',.22,{from:.18+i*.05,time:.28,arc:.9,color:'#c3283c'});}},
  flayer:{e:'boneSword',m:'venom',hit:({q,side},b)=>{
    b.slash(q,side>0?.6:2.5,1.45,{w:.24,color:'#c7d65c',edge:'#faffd0'});if(b.u>.1)b.slash(q,side>0?-.9:4,1.25,{w:.22,color:'#8ea838',flip:-1});
    for(const d of [-1,1])b.art('plate',b.at(q,d*(.2+1.2*b.t),-.4-b.t+2*b.u*b.u),.42,{turn:d*b.t*4,fill:'#a9b2bd',k:b.hold(.45)});b.bits(q,7,1.5,'drop',{color:'#b4d63c'});}},
  hexer:{e:'rune',m:'spirit',mark:['rune',2.6,'all'],hit:({foes,friends},b)=>{
    foes.forEach((a,i)=>{b.art('rune',b.at(a,0,-.3),1.05*(1+b.t*.5),{turn:-b.u*3,fill:'#86f0b8',k:b.hold(.25)});b.bits(a,6,1.6,'ghost',{seed:i,size:.24});});
    friends.forEach((a,i)=>{b.ring(b.at(a,0,.4),1.05*b.pop(i*.04),.12,{k:b.hold()});b.rise(a,4,'diamond',{seed:i,color:'#dcffe9'});});}},
  slayer:{e:'spear',m:'blood',fly:{shape:'spear',size:1.5,arc:.25,turn:0},mark:['cracks',2.2],hit:({q,aim},b)=>{
    b.art('spear',b.at(q,-Math.cos(aim)*.5,-Math.sin(aim)*.5),1.7,{turn:aim,fill:'#ffe08a',k:b.hold(.45)});b.art('crown',b.at(q,0,-1.5-b.t*.5),.7*b.pop(.08),{turn:b.t*.6,fill:'#ffcf57',k:b.hold(.45)});b.ring(q,.5+1.5*b.t,.2*(1-b.u),{k:b.hold(.3)});b.bits(q,9,1.7,'drop',{color:'#c41a30'});}},
  // Horde
  grunt:{e:'axe',m:'blood',mark:['cracks',1.8],hit:({q,side},b)=>{
    b.slash(q,side>0?-.7:3.8,1.4,{w:.5,color:'#d3202c',edge:'#ffb39c'});if(b.u>.09)b.slash(q,side>0?.9:2.2,1.15,{w:.42,color:'#ff654b',flip:-1});b.bits(q,9,1.7,'drop',{color:'#b90f24'});}},
  headhunter:{e:'thorn',m:'venom',fly:{shape:'thorn',size:.5,arc:.5,turn:tau/4},mark:['puddle',3.4],hit:({q,foes},b)=>{
    for(let i=0;i<6;i++){const a=i*tau/6+.3;b.art('petal',b.at(q,Math.cos(a)*.95*b.pop(),Math.sin(a)*.62*b.pop()),.72*b.pop(),{turn:a,flat:.8,fill:i%2?'#8fc62c':'#c7ee4d',k:.9*b.hold(.5)});}
    b.disc(q,.36*b.pop(),b.hold(.5),'#5e2a86',1);foes.forEach((a,i)=>b.rise(a,5,'drop',{seed:i,size:.19}));}},
  raider:{e:'jawTop',m:'bone',mark:['tracks',2.4],hit:({q,side},b)=>{
    const gap=.95*(1-clamp(b.u/.11)),k=b.hold(.4);b.glow(q,1.7,.6-b.u);
    b.art('jawTop',b.at(q,0,-.4-gap),1.4,{flip:side,k,fill:'#e8b48a'});b.art('jawBottom',b.at(q,0,.3+gap),1.35,{flip:side,k,fill:'#c97a4c'});
    if(b.u>.1)b.bits(q,7,1.6,'fang',{size:.17,color:white});}},
  shaman:{e:'flame',m:'fire',mark:['scorch',2,'ally'],hit:({friends,p},b)=>{
    for(const a of friends){for(let i=0;i<6;i++){const v=i*tau/6+b.u*7;b.art('flame',b.at(a,Math.cos(v)*1.05,Math.sin(v)*.6+.3),.36*b.pop(i*.02),{fill:i%2?'#ffcf4a':'#ff7426',k:b.hold()});}
      b.ring(b.at(a,0,.3),1.05,.09,{k:.7*b.hold()});b.glow(a,1.6,.5*b.hold());}b.rise(p,5,'flame');}},
  ironmaw:{e:'plate',m:'iron',mark:['cracks',2.6],hit:({q,foes,side},b)=>{
    b.art('jawTop',b.at(q,0,-.55-.8*(1-clamp(b.u/.1))),1.15,{flip:side,fill:'#6f7787',k:b.hold(.3)});
    foes.forEach((a,i)=>{for(const d of [-1,1])b.art('plate',b.at(a,d*(.2+1.5*b.t),-.3-1.7*b.t+2.6*b.u*b.u),.5,{turn:d*b.t*4,fill:d>0?'#ffc085':'#a8afbd',k:b.hold(.5)});b.bits(a,4,1.2,'spark',{seed:i});});}},
  demolisher:{e:'pot',m:'fire',fly:{shape:'pot',size:.62,arc:2.6,spin:8,n:3,color:'#8c4b2f',fire:'#ff8330'},mark:['scorch',3.6,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const g=b.at(a,0,.65);b.disc(g,1.35*b.pop(i*.03),.75*b.hold(),'#3a1b14');b.disc(g,1.1*b.pop(i*.03),.6*b.hold(),'#ff6a1f');
      b.spikes(g,5,.95,'flame',{seed:i+2,size:.66+.12*Math.sin(b.u*24+i),color:i%2?'#ffb13d':'#ff7a26',lean:0,gap:i*.04});b.glow(a,2,.7*b.hold(.2));b.bits(a,4,1.7,'rock',{color:'#a55a3a',seed:i});});}},
  tauren:{e:'hoof',m:'stone',mark:['cracks',4.4,'all'],hit:({p,q,aim,foes},b)=>{
    const from=b.at(p,0,.7),end=b.at(q,Math.cos(aim)*2.6,Math.sin(aim)*2.6+.7),v=clamp(b.u/.2),points=[from];
    for(let i=1;i<9;i++)if(i/8<=v)points.push(b.at(b.lerp(from,end,i/8),(hash(i)-.5)*.5,(hash(i+9)-.5)*.6));
    b.alpha(b.hold(.6),()=>{b.line(points,.75,'#1d100b');b.line(points,.36,'#ff7a2a');b.line(points,.13,'#ffe08a');});
    points.forEach((a,i)=>{if(i)for(const d of [-1,1])b.art('rock',b.at(a,d*.42,-.25-.5*Math.sin(clamp(b.u*2-i*.06)*Math.PI)),.36,{fill:'#8d7763',turn:i+d*b.t,k:b.hold(.55)});});foes.forEach((a,i)=>b.bits(a,4,1.4,'rock',{color:'#a18a72',seed:i}));}},
  wyvern:{e:'fang',m:'venom',fly:{shape:'drop',size:.5,arc:.4,n:3,turn:-tau/4},mark:['puddle',2.8,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{for(let j=0;j<5;j++){const v=clamp(b.u*2.4-j*.12);if(v>0&&v<1)b.art('drop',b.at(a,(j-2)*.42,-3+v*3.6),.27,{});}
      const g=b.at(a,0,.65);b.disc(g,1.1*b.pop(.12),.6*b.hold(),'#4f7d14');for(let j=0;j<4;j++){const v=(b.u*2.2+j*.27)%1;b.ring(b.at(g,Math.cos(j*2)*.6,Math.sin(j*2)*.3-v*.35),.08+.17*v,.06,{flat:1,k:(1-v)*b.hold()});}});}},
  drummer:{e:'drum',m:'wood',hit:({p,friends},b)=>{
    b.art('drum',b.at(p,0,-1.35),.95*(1+.18*Math.abs(Math.sin(b.u*19))*(1-b.u)),{k:b.hold()});
    for(let i=0;i<4;i++){const v=clamp(b.u*1.7-i*.2);b.ring(b.at(p,0,.5),.5+4*v,.24*(1-v),{k:1-v,color:i%2?'#ffd08a':undefined});}
    friends.forEach(a=>{b.ring(a,.95*b.pop(.1),.13,{flat:1,k:b.hold()});b.art('note',b.at(a,.35,-1.1-b.t*.5),.38*b.pop(.12),{fill:'#ffe0a8',k:b.hold()});});}},
  mammoth:{e:'tusk',m:'stone',mark:['tracks',6],hit:({p,q,side,foes},b)=>{
    const m=b.lerp(p,q,.75);for(const d of [-1,1])b.art('tusk',b.at(m,-side*.9+side*b.pop()*1.3,d*.55),1.7,{flip:side,turn:-side*.6*b.t+d*.1,fill:'#fff2d8',k:b.hold(.35)});
    for(let i=0;i<7;i++)b.puff(b.at(q,(i-3)*.75,.5-b.t*(.6+hash(i))),1.1+b.t*.6,.5*b.hold(.25),'#a98a68');foes.forEach((a,i)=>b.bits(a,5,2,'rock',{color:'#97795d',seed:i,size:.28}));}},
  blademaster:{e:'sword',m:'fire',mark:['scorch',5,'self'],hit:({p},b)=>{
    const g=b.at(p,0,.6),k=b.hold(.5);for(let i=0;i<5;i++)b.ring(b.at(g,Math.sin(b.u*12+i)*.12,-i*.62),(1.9-i*.12)*(.6+.4*b.pop()),.26-i*.02,{flat:.42,start:b.u*18+i*1.3,sweep:3.9,color:i%2?'#6b5450':'#ff5029',k});
    for(let i=0;i<4;i++){const a=b.u*15+i*tau/4;b.art('sword',b.at(p,Math.cos(a)*1.9,Math.sin(a)*.9),.78,{turn:a+tau/4,fill:'#ffdac4',k});}b.bits(p,10,3,'flame',{color:'#ff9340',size:.2});}},
  varka:{e:'rock',m:'fire',mark:['scorch',3,'all'],hit:({p,foes,friends},b)=>{
    foes.forEach((a,i)=>{const y=-.2-1.6*b.t;b.glow(b.at(a,0,y),1.4,.9*b.hold(.3));b.art('rock',b.at(a,0,y),.55,{fill:'#3a2526',turn:b.u*3+i,k:b.hold(.45)});
      b.alpha(b.hold(.45),()=>b.line([b.at(a,-.3,y+.1),b.at(a,0,y-.12),b.at(a,.28,y+.14)],.12,'#ffb13d'));b.spikes(b.at(a,0,.6),4,.6,'flame',{seed:i,size:.5});});friends.forEach(a=>b.ring(a,1.2-b.t*.5,.12,{k:b.hold()}));b.ring(b.at(p,0,.6),1.4,.1,{k:b.hold()});}},
  drogan:{e:'tower',m:'iron',mark:['cracks',2.2],hit:({friends,q},b)=>{
    friends.forEach((a,i)=>b.art('tower',b.at(a,0,-.1-1.1*(1-b.pop(i*.07))),1.05,{fill:i%2?'#b06a4a':'#8b8f9d',k:.92*(b.u>i*.07?1:0)*b.hold(.66)}));
    for(let i=1;i<friends.length;i++)b.alpha(b.hold(.66),()=>b.line([friends[0],friends[i]],.17*b.pop(.16),'#ff985d'));b.art('spark',q,1.25*b.pop(),{fill:'#ffd9b0',k:b.hold(.2)});b.bits(q,6,1.4,'spark');}},
  razka:{e:'axe',m:'steel',fly:{shape:'axe',size:.75,arc:.6,spin:15,n:3},hit:({foes,p},b)=>{
    foes.forEach((a,i)=>{b.slash(a,i*1.9-.6,1.15,{w:.4});b.art('axe',b.at(a,.12,-.35),.72,{turn:.5+i+Math.sin(b.u*60)*.06*(1-b.u),fill:'#ffd3a0',k:b.hold(.5)});b.bits(a,4,1.3,'spark',{seed:i});});
    b.ring(p,1.2,.12,{start:b.u*9,sweep:3.5,k:b.hold(.2)});}},
  mogran:{e:'hammer',m:'stone',mark:['crater',4.6],hit:({q,foes},b)=>{
    const g=b.at(q,0,.65);b.disc(g,1.5*b.pop(),.8*b.hold(),'#2b1511');b.disc(g,1.15*b.pop(),.9*b.hold(),'#ff5f24');b.disc(g,.6*b.pop(),b.hold(),'#ffd365');
    for(let i=-2;i<=2;i++){const v=clamp(b.u*1.5);b.streak(b.at(g,i*1.05*v,-2.6*Math.sin(v*Math.PI)*(1-Math.abs(i)*.16)),b.at(g,i*.3,0),.55,i%2?'#ffa53c':'#ff5f24',b.hold(.35));}
    b.bits(g,12,2.8,'rock',{color:'#59352a',size:.3,up:2.6,fall:3.6});foes.forEach(a=>b.glow(a,1.5,.6-b.u));}},
  // Undead
  ghoul:{e:'paw',m:'blood',mark:['cracks',1.5],hit:({q,p,side},b)=>{
    for(let i=-1;i<=1;i++)b.slash(b.at(q,i*.46,i*.06),side>0?.5:2.64,1.05,{w:.3,color:'#a3122a',edge:'#ff9279'});
    for(let i=0;i<4;i++)b.dart(q,p,'drop',.3,{from:.12+i*.06,time:.3,arc:.5,color:'#d32640'});b.bits(q,6,1.3,'drop',{color:'#8e0f22'});}},
  skeleton:{e:'rib',m:'bone',mark:['cracks',2,'self'],hit:({p,q},b)=>{
    b.art('rib',b.at(p,0,.1-.5*b.pop()),1.25*b.pop(),{fill:'#f2ead0',k:.94*b.hold(.68)});for(const d of [-1,1])b.art('bone',b.at(p,d*1.05,.1),.75*b.pop(.08),{turn:1.2*d,fill:'#d9cfae',k:b.hold(.68)});
    b.art('spark',q,.75*b.pop(),{fill:'#d3ebd5',k:b.hold(.2)});b.bits(p,6,1.3,'bone',{size:.2,color:'#efe3c4'});}},
  cryptfiend:{e:'diamond',m:'web',fly:{shape:'pod',size:.45,arc:.7,spin:6,color:'#f3eaff'},mark:['web',3.6,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const k=b.hold(.72),z=(1.75-.75*clamp(b.u/.16))*(b.u<.02?0:1);
      b.alpha(k,()=>{for(let j=0;j<4;j++){const v=j*tau/8+.2;b.line([b.at(a,Math.cos(v)*1.15*z,Math.sin(v)*1.05*z),b.at(a,-Math.cos(v)*1.15*z,-Math.sin(v)*1.05*z)],.085,'#ffffff');}
        for(const r of [.38,.72,1.05]){const ps=[];for(let j=0;j<=8;j++){const v=j*tau/8+.2;ps.push(b.at(a,Math.cos(v)*r*z*1.05,Math.sin(v)*r*z*.95));}b.line(ps,.085,r>.6?'#d8bfff':'#ffffff');}});});}},
  necromancer:{e:'skull',m:'spirit',mark:['rune',3],hit:({p,q,friends},b)=>{
    b.art('skull',b.at(q,0,-.5-b.t*.7),.9*b.pop(),{fill:'#c9ffd0',k:.9*b.hold(.35)});b.glow(q,1.8,.7-b.u);
    friends.forEach((a,i)=>{b.dart(q,a,'ghost',.55,{from:.1+i*.05,time:.38,arc:1.2,spin:.001});if(b.u>.45){b.glow(a,1.5,.8*b.hold(.5));b.rise(a,4,'ghost',{size:.22,seed:i});}});}},
  banshee:{e:'ghost',m:'spirit',hit:({p,q,aim,foes},b)=>{
    for(let i=0;i<5;i++){const v=clamp(b.u*2-i*.13);if(v>0&&v<1)b.ring(b.lerp(p,q,v*1.15),.45+1.5*v,.2*(1-v*.6),{flat:1,start:aim-.95,sweep:1.9,k:(1-v)*1.8,color:i%2?white:undefined});}
    b.art('ghost',b.at(p,0,-1.1),1.05*b.pop(),{fill:'#e3fff7',k:.85*b.hold(.4)});foes.forEach(a=>b.art('eye',b.at(a,0,-1.5),.5*b.pop(.15),{k:b.hold()}));}},
  abomination:{e:'pod',m:'venom',mark:['puddle',6.4,'self'],hit:({p,foes},b)=>{
    for(let i=0;i<9;i++){const a=i*tau/9;b.puff(b.at(p,Math.cos(a)*2.6*b.t,Math.sin(a)*1.6*b.t),1.3+.5*b.t,.55*b.hold(.35),i%2?'#7f9f2a':'#5a6b22');}
    b.bits(p,10,3,'drop',{size:.26});for(let i=0;i<8;i++){const a=i*2.3+b.u*11;b.disc(b.at(p,Math.cos(a)*(1+i*.2),Math.sin(a*1.3)*.9-.7),.075,b.hold(),'#1a1c10',1);}foes.forEach((a,i)=>b.rise(a,3,'drop',{seed:i}));}},
  graveengine:{e:'bell',m:'spirit',mark:['rune',5.4],hit:({q,foes},b)=>{
    const a=b.at(q,0,-2);b.art('bell',a,1.75*b.pop(),{turn:Math.sin(b.u*9)*.42*(1-b.u*.6),fill:'#8f7bd0',k:.86*b.hold(.6)});b.glow(a,2.4,.4*b.hold());
    for(let i=0;i<3;i++){const v=clamp(b.u*1.6-i*.22);b.ring(b.at(q,0,.6),.4+3.6*v,.22*(1-v),{k:1-v});}foes.forEach(f=>b.art('skull',b.at(f,0,-.9-b.t*.5),.42*b.pop(.12),{fill:'#d9ccff',k:b.hold(.5)}));}},
  frostwyrm:{e:'shard',m:'ice',mark:['frost',4.4,'all'],hit:({p,q,aim,foes},b)=>{
    const from=b.at(p,0,1),end=b.at(q,Math.cos(aim)*3.4,Math.sin(aim)*3.4+.6);
    for(let i=1;i<8;i++){const a=b.lerp(from,end,i/7);b.puff(a,.9,.35*b.hold(.4),'#d9f5ff');b.spikes(a,3,.65,'shard',{seed:i,size:.85+.25*(i%3),gap:i*.025,color:i%2?'#bfeeff':'#89d6f7'});}foes.forEach((a,i)=>b.bits(a,4,1.3,'shard',{color:white,seed:i}));}},
  reaper:{e:'scythe',m:'spirit',hit:({p,q,side},b)=>{
    b.slash(b.at(q,-side*.5,0),side>0?0:Math.PI,2.3,{w:.42,color:'#7b2fd0',edge:'#ecd3ff',flip:side,flat:.8});
    b.art('scythe',b.at(p,side*.7,-1),1.35,{flip:-side,turn:side*(-1+2.1*clamp(b.u/.15)),fill:'#d6c5ea',k:b.hold(.25)});b.dart(q,p,'ghost',.5,{from:.2,time:.35,arc:.8,spin:.001});}},
  titan:{e:'tomb',m:'stone',mark:['cracks',7,'self'],hit:({p,foes},b)=>{
    const g=b.at(p,0,.8);for(let i=0;i<7;i++){const a=i*tau/7+.4,v=b.pop(.02*i);b.art('tomb',b.at(g,Math.cos(a)*2.7,Math.sin(a)*1.6-.6*v),.85*v,{turn:Math.cos(a)*.3,fill:i%2?'#8d86a0':'#6c667e',k:b.hold(.68)});}
    b.ring(g,.8+3*b.t,.34*(1-b.u),{k:b.hold(.3)});foes.forEach((a,i)=>b.bits(a,4,1.6,'bone',{size:.24,color:'#efe3c4',seed:i}));for(let i=0;i<4;i++)b.puff(b.at(g,(i-1.5)*1.3,-b.t*.6),1.2,.4*b.hold(.3),'#51485e');}},
  deathknight:{e:'boneSword',m:'spirit',mark:['rune',6,'self'],hit:({p,foes},b)=>{
    const a=b.at(p,0,-2),k=b.hold(.55);b.glow(a,3,.55*k);b.disc(a,1.15*b.pop(),k,'#120a1d',1);b.ring(a,1.2*b.pop(),.17,{flat:1,k});
    for(let i=0;i<10;i++){const v=i*tau/10+b.u*2,r=2.7-1.3*((b.u*2+i*.37)%1);b.streak(b.at(a,Math.cos(v)*r,Math.sin(v)*r),b.at(a,Math.cos(v)*1.25,Math.sin(v)*1.25),.13,'#db93ff',k);}
    foes.forEach((f,i)=>{b.dart(f,a,'ghost',.6,{from:.05+i*.04,time:.42,spin:.001,color:'#e8c8ff'});b.slash(f,-.9,1.1,{w:.4,color:'#6e2b9c'});});}},
  nyxara:{e:'crown',m:'ice',mark:['frost',5.6],hit:({q,foes},b)=>{
    const g=b.at(q,0,.65),v=clamp(b.u/.25),k=b.hold();b.disc(g,2.4*v,.4*k,'#bfeaff');
    b.alpha(k,()=>{for(let i=0;i<8;i++){const a=i*tau/8+.2,m=b.at(g,Math.cos(a)*1.25*v,Math.sin(a)*.8*v);b.line([g,m,b.at(g,Math.cos(a+.18)*2.4*v,Math.sin(a+.18)*1.55*v)],.09,white);b.line([m,b.at(g,Math.cos(a-.3)*1.9*v,Math.sin(a-.3)*1.2*v)],.07,'#7fcaff');}});
    b.art('crown',b.at(q,0,-1.7),.7*b.pop(.1),{fill:'#d5f1ff',k});foes.forEach((a,i)=>b.spikes(b.at(a,0,.6),3,.6,'shard',{seed:i,size:.55,color:'#a9e2ff'}));}},
  vargul:{e:'fang',m:'blood',mark:['cracks',2],hit:({p,q,side},b)=>{
    b.slash(q,side>0?-.35:3.5,1.9,{w:.62,color:'#c3123c',edge:'#ffc0c9'});b.bits(q,9,1.8,'drop',{color:'#a80d2b',size:.24});
    b.alpha(b.hold(.45),()=>{for(const d of [-1,1]){const ps=[];for(let i=0;i<=8;i++){const v=i/8,o=b.lerp(q,p,v);ps.push(b.at(o,0,-Math.sin(v*Math.PI)*.9+Math.sin(v*9+b.u*14)*.16*d));}if(b.u>.1)b.line(ps,.17,d>0?'#f44069':'#8d0c2c');}});b.glow(p,1.7,.7*b.hold(.3));}},
  vesper:{e:'note',m:'spirit',mark:['rune',4.4],hit:({q,foes},b)=>{
    for(let i=0;i<5;i++){const a=i*tau/5+b.u*2.2;b.art('ghost',b.at(q,Math.cos(a)*1.75*b.pop(),-.5+Math.sin(a)*.95),.58*b.pop(i*.03),{fill:i%2?'#e5cfff':'#cd9aff',k:.88*b.hold(.5)});}
    b.ring(b.at(q,0,-.4),1.75,.07,{flat:.55,k:.6*b.hold()});foes.forEach((a,i)=>b.art('note',b.at(a,.3,-1-b.t),.36,{fill:white,k:b.hold(.4)}));}},
  ossian:{e:'boneSword',m:'bone',mark:['cracks',3.4],hit:({p,q,side,foes},b)=>{
    const v=clamp(b.u/.18);b.art('boneSword',b.at(b.lerp(p,q,.55),0,-.4),2.1,{turn:side*(-.6+2.2*v),fill:'#efe8d2',k:b.hold(.4)});
    b.slash(b.lerp(p,q,.6),side>0?0:Math.PI,2,{w:.24,color:'#bcc8ee',flip:side,flat:.8});foes.forEach((a,i)=>b.bits(a,5,1.4,'bone',{size:.2,color:'#efe3c4',seed:i}));b.art('plate',b.at(q,side*b.t,-.4-b.t),.45,{turn:b.t*3,fill:'#a8afbd',k:b.hold(.4)});}},
  // Grove
  oak:{e:'tree',m:'wood',mark:['roots',3.4,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const g=b.at(a,0,.75),v=clamp(b.u/.15),k=b.hold(.7);b.alpha(k,()=>{for(let j=-2;j<=2;j++){const bend=-Math.sign(j||1)*.55;
      const ps=[b.at(g,j*.6,0),b.at(g,j*.62,-.75*v),b.at(g,j*.5+bend*.4*v,-1.35*v),b.at(g,j*.2+bend*v*.5,-1.6*v)];b.line(ps,.36,'#2a1a10');b.line(ps,.22,j%2?'#7c5530':'#94683b');}});b.bits(a,4,1.2,'leaf',{seed:i,color:'#93de62'});});}},
  dryad:{e:'thorn',m:'leaf',fly:{shape:'leaf',size:.55,arc:.35},mark:['roots',2],hit:({q},b)=>{
    b.art('thorn',b.at(q,-.1,-.1),.7,{turn:1.2,fill:'#e8ffae',k:b.hold(.5)});b.alpha(b.hold(.65),()=>{const ps=[];for(let i=0;i<=14*clamp(b.u/.3);i++){const v=i*.75;ps.push(b.at(q,Math.cos(v)*(.95-i*.035),.75-i*.12+Math.sin(v)*.24));}if(ps.length>1){b.line(ps,.22,'#21330f');b.line(ps,.12,'#86bb35');}});b.bits(q,7,1.4,'leaf',{color:'#b7e552'});}},
  nightcat:{e:'cat',m:'spirit',hit:({p,q,side},b)=>{
    const v=clamp(b.u/.16),a=b.lerp(p,q,.35+.75*v);b.art('cat',b.at(a,0,-.9*Math.sin(v*Math.PI)-.3),1.45,{flip:side,turn:side*(-.35+.6*v),fill:'#1c2b3c',rim:'#77ffcf',k:b.hold(.3)});
    for(const d of [-1,1])b.disc(b.at(a,side*1.05,-.9*Math.sin(v*Math.PI)-.62+d*.09),.1,b.hold(.3),'#d8ff7a',1);if(b.u>.14)for(let i=-1;i<=1;i++)b.slash(b.at(q,i*.32,0),side>0?.6:2.5,.9,{w:.22});}},
  druid:{e:'cloud',m:'water',hit:({friends},b)=>{
    friends.forEach((a,i)=>{const y=-2.1,k=b.hold(.7);b.art('cloud',b.at(a,Math.sin(b.u*4+i)*.1,y),.92*b.pop(i*.03),{fill:'#d5f0e6',k:.94*k});
      for(let j=0;j<6;j++){const v=(b.u*2.6+j*.23)%1;b.art('drop',b.at(a,(j-2.5)*.27,y+.5+v*2.2),.15,{fill:'#6fd6ff',k:(1-v)*2*k});}if(b.u>.3)b.art('leaf',b.at(a,.45,.2-b.t*.4),.3*b.pop(.3),{turn:-.8,fill:'#7effab',k});b.ring(b.at(a,0,.75),.95,.07,{k});});}},
  briarhide:{e:'paw',m:'wood',mark:['cracks',2.4],hit:({q,p},b)=>{
    const v=clamp(b.u/.12),k=b.hold(.45);for(const d of [-1,1])b.art('paw',b.at(q,d*(1.9-1.15*v),-.1),1.15,{turn:-d*1.15,flip:d,fill:d>0?'#8a5a33':'#a26c3e',k});if(v>=1)b.art('spark',q,1.1*b.pop(.1),{fill:'#ffe2a6',k:b.hold(.25)});guard(b,p,'pod',.7);}},
  moth:{e:'moth',m:'pollen',mark:['puddle',3.6],hit:({q,foes},b)=>{
    const flap=.55+.45*Math.abs(Math.cos(b.u*15));b.art('moth',b.at(q,0,-1.7-.3*Math.sin(b.u*8)),1.35*b.pop(),{wide:flap,fill:'#d58be8',k:.92*b.hold()});for(const d of [-1,1])b.disc(b.at(q,d*.75*flap,-1.95),.2,b.hold(),'#fff0a8',1);
    foes.forEach((a,i)=>{b.puff(a,1.1,.45*b.hold(.3),'#c77be0');for(let j=0;j<6;j++){const v=(b.u*1.4+hash(i*7+j))%1;b.disc(b.at(a,(hash(j+i)-.5)*1.8,-1.6+v*2.2),.08,(1-v)*b.hold(),'#ffd6ff',1);}});}},
  briarshot:{e:'pod',m:'leaf',fly:{shape:'pod',size:.7,arc:3,spin:6,color:'#a5702a'},mark:['roots',4.8],hit:({q},b)=>{
    const g=b.at(q,0,.7);b.spikes(g,13,2,'thorn',{size:.8,color:'#6e8b2c',lean:.7});b.spikes(g,6,1,'thorn',{size:1,seed:9,color:'#a4b944',lean:.5});b.bits(q,10,2.6,'pod',{size:.22,color:'#edaa44',up:2,fall:3.2});b.glow(q,1.8,.7-b.u*2);}},
  owl:{e:'wing',m:'feather',mark:['tracks',2.6],hit:({p,q,aim,foes,side},b)=>{
    const v=clamp(b.u/.25),end=b.at(q,Math.cos(aim)*3,Math.sin(aim)*3-.8),a=b.lerp(p,end,v);a.y+=Math.sin(v*Math.PI)*.8*b.s;
    b.disc(b.at(q,0,-3),.75*b.pop(),.9*b.hold(.5),'#f4ffd8',1);b.streak(p,a,.7,'#e6ffcc88',b.hold(.2));for(const d of [-1,1])b.art('wing',b.at(a,d*.62,-.1),.85,{flip:d,turn:d*-.35,fill:white,k:b.hold(.3)});
    foes.forEach((f,i)=>b.bits(f,5,1.4,'feather',{size:.26,color:white,seed:i,fall:1.4}));}},
  sylva:{e:'thornCrown',m:'leaf',mark:['roots',6],hit:({q,foes,friends},b)=>{
    b.art('thornCrown',b.at(q,0,-.2),2.7-1.3*b.pop(),{flat:.72,turn:b.t*.6,fill:'#5f7f1f',k:b.hold(.55)});b.ring(b.at(q,0,-.2),1.5,.1,{k:b.hold(.5)});foes.forEach((a,i)=>b.spikes(b.at(a,0,.6),4,.55,'thorn',{seed:i,size:.6,color:'#b8c53c'}));friends.forEach(a=>guard(b,a,'crown',.7));}},
  spore:{e:'mushroom',m:'pollen',mark:['puddle',5,'self'],hit:({p,foes},b)=>{
    const h=b.pop();b.puff(b.at(p,0,.2),2.3*b.t+.5,.6*b.hold(.4),'#d9722e');for(let i=0;i<6;i++){const a=i*tau/6;b.puff(b.at(p,Math.cos(a)*1.6*b.t,-.9+Math.sin(a)*.9*b.t),1.1,.5*b.hold(.35),i%2?'#ff9452':'#b8542a');}
    b.art('mushroom',b.at(p,0,-1.4-b.t*.5),1.3*h,{fill:'#ff8a4a',k:.92*b.hold(.5)});for(const d of [-1,0,1])b.disc(b.at(p,d*.6*h,-1.9-b.t*.5+Math.abs(d)*.25),.17*h,b.hold(.5),'#ffe6c8',1);foes.forEach((a,i)=>b.rise(a,4,'mushroom',{seed:i,size:.2}));}},
  worldtree:{e:'tree',m:'leaf',mark:['roots',4.4,'all'],hit:({foes,friends},b)=>{
    friends.forEach((a,i)=>{for(const d of [-1,1])b.art('tree',b.at(a,d*.95,.75-.85*b.pop(i*.03)),.85*b.pop(i*.03),{fill:d>0?'#5cab3f':'#83cf52',k:b.hold(.7)});b.rise(a,4,'leaf',{seed:i,turn:true});b.glow(a,1.5,.4*b.hold());});
    foes.forEach((a,i)=>b.spikes(b.at(a,0,.7),6,.9,'thorn',{seed:i,size:.7,color:'#8a6236',lean:-.7}));}},
  faelan:{e:'antlers',m:'leaf',mark:['tracks',4.4,'self'],hit:({p,foes,side},b)=>{
    const v=clamp(b.u/.2);b.art('antlers',b.at(p,side*(-.5+1.2*v),-1.1),1.75*b.pop(),{turn:side*(-.75+1.4*v),fill:'#e8d2a0',k:b.hold(.4)});b.glow(b.at(p,0,-1),2,.5*b.hold(.3));
    b.ring(b.at(p,0,.5),2.3,.26*b.hold(.2),{start:(side>0?-1.4:1.7)+v,sweep:2.4*v,k:b.hold(.3)});foes.forEach((a,i)=>{b.art('spark',a,.8*b.pop(.12),{k:b.hold(.3)});b.bits(a,4,1.3,'leaf',{seed:i});});}},
  linnet:{e:'arrow',m:'wood',fly:{shape:'arrow',size:.6,arc:.8,n:3},mark:['roots',2.4,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const g=b.at(a,0,.6),z=1.7-.95*clamp(b.u/.18),k=b.hold(.7);for(let j=0;j<3;j++){b.ring(b.at(g,0,-j*.3),z*(1-j*.09),.2,{flat:.45,color:'#2b3c10',k});b.ring(b.at(g,0,-j*.3),z*(1-j*.09),.11,{flat:.45,color:j%2?'#7ea52a':'#bbed48',k,start:j,sweep:5.4});}
      b.bits(a,4,1.1,'thorn',{seed:i,size:.15});});}},
  mira:{e:'petal',m:'pollen',hit:({friends},b)=>{
    friends.forEach((a,j)=>{const v=clamp(b.u/.3),k=b.hold(.7);for(const i of [0,4,1,3,2]){const o=(i-2)*(1.05-.72*v);b.art('petal',b.at(a,Math.sin(o)*.75,.55-Math.cos(o)*.8),.98,{turn:o-tau/4,fill:i%2?'#ff97cd':'#ffc3e2',k:.85*k});}b.bits(a,4,1.3,'petal',{size:.18,seed:j,color:'#ffd7ec',fall:1.3});});}},
  rowth:{e:'paw',m:'stone',mark:['cracks',3,'all'],hit:({q,foes,side},b)=>{
    foes.forEach((a,i)=>{for(let j=-1;j<=1;j++){const x=j*.5,v=clamp(b.u/.1);b.alpha(b.hold(.5),()=>{const ps=[b.at(a,x-side*.55,-1),b.at(a,x-side*.55+side*1.1*v,-1+2*v)];b.line(ps,.34,'#2a170d');b.line(ps,.19,'#ffd694');});}b.bits(a,5,1.3,'rock',{color:'#7a5a3c',seed:i});});b.art('paw',b.at(q,0,-1.7),.85*b.pop(),{fill:'#8a6240',turn:side*.4*b.t+Math.PI,k:b.hold(.3)});}},
  // Storm
  crag:{e:'hand',m:'stone',mark:['cracks',2.6],hit:({q},b)=>{
    const v=b.pop(),a=b.at(q,0,1.1-1.3*v);b.art('rock',b.at(a,0,-.35),.95,{fill:'#8a93a3',k:b.hold(.6),wide:.85});for(let i=-1;i<=2;i++)b.art('rock',b.at(a,(i-.5)*.42,-.95),.3,{fill:'#a7b0bf',k:b.hold(.6)});b.art('slab',b.at(a,0,.65),.6,{fill:'#6b7382',k:b.hold(.6)});
    b.bits(b.at(q,0,.6),9,1.8,'rock',{color:'#929aa8',size:.24,up:1.8,fall:3});}},
  harpoon:{e:'harpoon',m:'iron',fly:{shape:'harpoon',size:.95,arc:.35,rope:true},hit:({p,q,aim,foes},b)=>{
    const k=b.hold(.65),sag=.55*Math.sin(clamp(b.u*5)*Math.PI);b.alpha(k,()=>{const ps=[];for(let i=0;i<=8;i++)ps.push(b.at(b.lerp(p,q,i/8),0,sag*Math.sin(i/8*Math.PI)));b.line(ps,.2,'#2a1d14');b.line(ps,.1,'#d9b98a');});
    foes.forEach((a,i)=>{b.art('harpoon',b.at(a,-Math.cos(aim)*.5,-Math.sin(aim)*.5),.95,{turn:aim,fill:'#cfe9f2',k});b.ring(a,.9,.12,{flat:1,k:b.hold(.3)});b.bits(a,4,1.1,'spark',{seed:i});});}},
  ram:{e:'hoof',m:'ice',mark:['frost',4.2],hit:({p,q,foes},b)=>{
    for(let i=0;i<9;i++){const v=clamp(b.u*2.2-i*.07),a=b.at(b.lerp(p,q,.2+v*1.3),(hash(i)-.5)*.5,(hash(i+4)-.5)*2+.3-Math.abs(Math.sin(v*8))*.35);if(v>0)b.art('rock',a,.3+.32*hash(i+8),{turn:v*8+i,fill:i%3?'#e9f7ff':'#8d98a8',k:b.hold(.4)});}
    for(let i=0;i<4;i++)b.puff(b.at(b.lerp(p,q,.4+i*.3*b.t),0,.3),1.2,.5*b.hold(.3),'#e6f7ff');foes.forEach((a,i)=>b.bits(a,3,1.3,'shard',{color:white,seed:i}));}},
  stormseer:{e:'spark',m:'volt',mark:['scorch',2.2,'all'],hit:({p,foes},b)=>{
    let from=p;foes.forEach((a,i)=>{if(b.u>=i*.05){b.bolt(from,a,Math.max(.8,1.6-i*.18),i+2);b.ring(a,.4+.9*b.t,.12,{flat:1,k:b.hold(.15)});b.bits(a,4,1.2,'spark',{seed:i,color:'#d6fdff',size:.16});}from=a;});}},
  golem:{e:'slab',m:'stone',mark:['cracks',4.6,'self'],hit:({p,foes},b)=>{
    const v=clamp(b.u/.4),r=2-.75*v;for(let i=0;i<6;i++){const a=i*tau/6+(1-v)*4;b.art('slab',b.at(p,Math.cos(a)*r,Math.sin(a)*r*.5-.15),.62,{fill:i%2?'#7c879c':'#98a5bb',turn:Math.cos(a)*.25,k:b.hold(.7)});}
    if(v>=1)b.ring(p,1.2,.12,{k:b.hold(.6)});b.ring(b.at(p,0,.6),.5+3*b.t,.22*(1-b.u),{k:b.hold(.2)});foes.forEach((a,i)=>b.bits(a,3,1,'spark',{seed:i}));}},
  rune:{e:'rune',m:'volt',mark:['rune',4.4],hit:({q,foes},b)=>{
    const v=clamp(b.u/.4);for(let i=0;i<6;i++){const a=i*tau/6+b.u*3,r=2.3*(1-v**2);if(v<1)b.art('rune',b.at(q,Math.cos(a)*r,Math.sin(a)*r*.7-.3),.48,{turn:-a*.4,fill:i%2?'#cfcaff':'#938bff'});}
    if(b.u>.36){const w=(b.u-.36)/.64;b.glow(q,3*(1-w)+.5,1-w);b.ring(q,.2+2.2*w,.25*(1-w),{k:1-w});}foes.forEach(a=>b.art('rune',b.at(a,0,-1.45),.42*b.pop(.1),{fill:'#e3e0ff',k:b.hold()}));}},
  coil:{e:'rivet',m:'volt',mark:['scorch',3,'all'],hit:({p,q,aim,foes},b)=>{
    const end=b.at(q,Math.cos(aim)*4,Math.sin(aim)*4),k=1-clamp((b.u-.12)/.42),a=b.at(p,0,-.7);for(const [w,col] of [[1.05,'#0f2438aa'],[.72,'#57dfff'],[.3,'#ffffff']])b.alpha(k,()=>b.line([a,end],w*k,col));
    for(let i=0;i<4;i++)b.ring(b.lerp(a,end,.15+i*.2),.75+.6*b.t,.1,{flat:1,k:b.hold(.2)});foes.forEach((f,i)=>{b.glow(f,1.7,1-b.u*2);b.bits(f,5,1.6,'rivet',{seed:i,color:'#c9f5ff'});});}},
  roc:{e:'cloud',m:'feather',mark:['tracks',5],hit:({q},b)=>{
    const g=b.at(q,0,.7),k=b.hold(.65);for(let i=0;i<7;i++){const r=(.7+i*.26)*(.5+.5*b.pop());b.ring(b.at(g,Math.sin(b.u*9+i*.5)*.14,-i*.52),r,.24,{flat:.36,start:b.u*(20-i)+i*1.1,sweep:4.3,color:i%2?'#eefcff':'#9ac5d8',k:.86*k});}
    b.ring(g,2.7*b.pop(),.09,{k:.7*k});for(let i=0;i<6;i++){const a=b.u*13+i*tau/6;b.art('feather',b.at(g,Math.cos(a)*2,Math.sin(a)*.8-.6-i*.35),.27,{turn:a,fill:white,k});}}},
  tor:{e:'hammer',m:'volt',mark:['scorch',4,'all'],hit:({p,foes},b)=>{
    foes.forEach((a,i)=>{b.alpha(b.hold(.3),()=>b.art('cloud',b.at(a,0,-6),1.5,{fill:'#4d5e78',rim:null}));b.bolt(b.at(a,.5,-6),b.at(a,0,.5),2,i*3+1);b.glow(b.at(a,0,.5),2.7,1-b.u*2.4);b.ring(b.at(a,0,.6),.4+1.7*b.t,.2*(1-b.u),{k:b.hold(.2)});});
    b.art('hammer',b.at(p,0,-2),1.1*b.pop(),{fill:'#d6f6ff',k:b.hold(.5)});}},
  rain:{e:'drop',m:'water',hit:({p,friends},b)=>{
    const v=b.u*1.5;for(let j=0;j<3;j++)b.ring(b.at(p,0,.65),Math.max(0,.5+4.2*v-j*.5),.3-j*.07,{color:['#2f86d6','#5abcff','#e2f6ff'][j],k:(1-v)*1.7});friends.forEach((a,i)=>{const z=b.pop(i*.05);b.art('drop',b.at(a,0,-.15),1.15*z,{fill:'#5abcff66',rim:'#c8edff',k:b.hold()});b.rise(a,5,'drop',{color:'#c8edff',seed:i});});}},
  leviathan:{e:'cloud',m:'volt',mark:['scorch',3.4,'all'],hit:({q,foes},b)=>{
    const sky=b.at(q,0,-4.6),k=b.hold(.6);for(let i=0;i<5;i++)b.art('cloud',b.at(sky,(i-2)*1.45,Math.abs(i-2)*.2+Math.sin(b.u*5+i)*.12),1.35,{fill:i%2?'#38475f':'#50627f',rim:null,k:.92*k*b.pop()});
    foes.forEach((a,i)=>{const d=i*.07;if(b.u>d&&b.u<d+.6){b.bolt(b.at(sky,(i-2)*1.1,.5),b.at(a,0,.3),1.45,i*7+3);b.ring(b.at(a,0,.6),.4+1.6*b.t,.16*(1-b.u),{k:b.hold(.3)});}});b.glow(sky,3.6,.6-b.u);}},
  astrid:{e:'lance',m:'volt',mark:['scorch',2.4,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const w=(b.u-i*.09)/.5;if(w<0||w>1)return;const k=1-w;b.alpha(k,()=>{const top=b.at(a,-1.2,-4.4);b.line([top,a],.55*k,'#1b3c7a');b.line([top,a],.34*k,'#4aa6ff');b.line([top,a],.13*k,white);});b.art('lance',b.at(a,.1,-.3),1,{turn:1.3,fill:'#cfefff',k});b.bits(a,6,1.6,'spark',{seed:i,delay:i*.09});b.glow(a,1.8,k*.9);});}},
  orrin:{e:'rune',m:'stone',mark:['rune',5.6,'self'],hit:({p,foes},b)=>{
    for(let i=0;i<3;i++){const v=clamp(b.u*1.5-i*.2);if(v>0)b.art('rune',b.at(p,0,.1),.8+2.3*v,{flat:.6,fill:'#859cff',k:(1-v)*.85});}b.art('slab',b.at(p,0,-1.6),.8*b.pop(),{fill:'#6d7690',k:b.hold()});b.art('rune',b.at(p,0,-1.65),.46*b.pop(),{fill:'#dfe5ff',rim:null,k:b.hold()});
    foes.forEach(a=>b.art('diamond',a,.85*b.pop(.1),{fill:'#859cff88',rim:'#dfe5ff',k:b.hold(.4)}));}},
  skadi:{e:'shard',m:'web',mark:['frost',3,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{for(let j=0;j<6;j++){const v=clamp(b.u*3-j*.17-i*.06);if(v<=0)continue;const x=(j-2.5)*.36,e=b.at(a,x+1.5*(1-v),-3.6*(1-v)+.3);b.art('shard',e,.4,{turn:Math.PI+.4,fill:j%2?'#d9f6ff':'#9fe5ff',k:v<1?1:b.hold(.5)});}b.puff(b.at(a,0,.5),1,.4*b.hold(.4),'#e3f8ff');});}},
  fenrik:{e:'jawTop',m:'volt',mark:['scorch',2.6],hit:({p,q,foes,side},b)=>{
    const k=b.hold(.35),gap=.8*(1-clamp(b.u/.1));for(const [n,y] of [['jawTop',-.6-gap],['jawBottom',.5+gap]])b.art(n,b.at(q,0,y),1.45,{flip:side,fill:'#1d3c74',rim:'#91beff',k});
    for(const d of [-1,1])b.bolt(b.at(q,d*.55,-1.5),b.at(q,d*.35,.7),.85,d+4,false);foes.slice(1).forEach((a,i)=>b.bolt(q,a,.7,i+8));b.glow(p,1.2,.4*b.hold(.3));}},
  // Oath
  vigil:{e:'tower',m:'holy',mark:['cracks',2,'ally'],hit:({friends},b)=>{
    friends.forEach((a,i)=>{const v=b.pop(i*.06);b.art('tower',b.at(a,0,-1.5+1.5*Math.min(1,v)),1.2,{fill:'#d9b98a',k:.92*v*b.hold(.7)});b.art('diamond',b.at(a,0,-1.55+1.5*Math.min(1,v)),.45,{fill:'#fff3d0',rim:null,k:v*b.hold(.7)});b.puff(b.at(a,0,.9),1.1,.45*b.hold(.2),'#b7a58a');});}},
  quarrel:{e:'quarrel',m:'fire',fly:{shape:'quarrel',size:.7,arc:.15,fire:'#ff8b38',color:'#ff6a3a'},mark:['scorch',2,'all'],hit:({p,q,aim,foes},b)=>{
    b.streak(p,b.at(q,Math.cos(aim)*1.5,Math.sin(aim)*1.5),.42,'#ff7a2caa',b.hold(.1));foes.forEach((a,i)=>{b.art('quarrel',b.at(a,-Math.cos(aim)*.3,-Math.sin(aim)*.3),.72,{turn:aim,fill:'#ff8c4e',k:b.hold(.5)});b.spikes(b.at(a,0,.4),4,.5,'flame',{seed:i,size:.5+.1*Math.sin(b.u*27),lean:0,color:'#ffb347'});});}},
  monk:{e:'hand',m:'feather',hit:({q,aim},b)=>{
    b.art('hand',b.at(q,0,-.2),1.25*b.pop(),{fill:'#fff0dc',rim:'#ff7a5c',k:b.hold(.35)});b.glow(q,1.9,.8-b.u*1.6);for(let i=0;i<3;i++){const v=clamp(b.u*1.7-i*.17);b.ring(b.at(q,Math.cos(aim)*v*1.6,Math.sin(aim)*v*1.6),.5+1.3*v,.12*(1-v),{flat:1.25,k:1-v,color:white});}}},
  templar:{e:'sword',m:'holy',mark:['holy',7,'self'],hit:({p,foes,friends},b)=>{
    const g=b.at(p,0,.7),k=b.hold();b.disc(g,3.2*b.pop(),.2*k);b.ring(g,3.2*b.pop(),.15,{k});b.ring(g,2.7*b.pop(),.06,{k,color:white});b.art('sword',b.at(p,0,-1.9+1.2*clamp(b.u/.14)),1.2,{turn:Math.PI,fill:'#fff4cc',k:b.hold(.5)});
    for(let i=0;i<9;i++){const a=i*tau/9;b.art('flame',b.at(g,Math.cos(a)*3.1*b.pop(),Math.sin(a)*2.05*b.pop()-.3),.38+.06*Math.sin(b.u*22+i),{fill:'#ffe28a',k});}foes.forEach(a=>b.glow(a,1.5,.8-b.u));friends.forEach((a,i)=>b.rise(a,4,'diamond',{color:white,seed:i}));}},
  abbess:{e:'flame',m:'holy',hit:({friends},b)=>{
    friends.forEach((a,i)=>{const k=b.hold();b.ring(b.at(a,0,.1),1.1,.06,{flat:.5,k:.7*k});for(let j=0;j<5;j++){const v=j*tau/5+b.u*2.4,o=b.at(a,Math.cos(v)*1.1,Math.sin(v)*.55);b.art('rivet',b.at(o,0,.12),.24,{turn:Math.PI,fill:'#f7eed8',k:k*b.pop(j*.03)});b.art('flame',b.at(o,0,-.32),.2,{fill:'#ffd36a',k:k*b.pop(j*.03)});b.glow(b.at(o,0,-.3),.5,.6*k);}guard(b,a,'shield',.62);});}},
  crusader:{e:'lance',m:'steel',mark:['tracks',3.4],hit:({p,q,aim,foes},b)=>{
    const v=clamp(b.u/.13),end=b.at(q,Math.cos(aim)*2,Math.sin(aim)*2),a=b.lerp(p,end,v);b.streak(p,a,.9,'#ffd48f88',b.hold(.2));b.streak(p,a,.35,white,b.hold(.15));b.art('lance',a,1.7,{turn:aim,fill:'#ffc077',k:b.hold(.35)});
    for(let i=0;i<4;i++)b.bits(b.at(b.lerp(p,end,i/4),0,.7),3,.7,'spark',{seed:i,size:.15});foes.forEach(f=>b.art('spark',f,.85*b.pop(.06),{fill:white,k:b.hold(.25)}));}},
  belfry:{e:'bell',m:'brass',mark:['cracks',6],hit:({p,q},b)=>{
    const a=b.at(p,0,-2.2);b.art('bell',a,1.4,{turn:Math.sin(b.u*22)*.35*(1-b.u),fill:'#e3a04a',k:b.hold(.6)});b.alpha(b.hold(.6),()=>b.line([b.at(a,.1,-.5),b.at(a,-.12,0),b.at(a,.18,.4)],.1,'#4a2412'));
    const g=b.at(q,0,.6);for(let i=0;i<4;i++){const v=clamp(b.u*1.7-i*.13);b.ring(g,.3+3.7*v,.34*(1-v),{k:(1-v)*1.5,color:i%2?'#fff1d6':undefined});}b.glow(g,2.6,.7-b.u*2);b.bits(g,8,2.6,'rock',{color:'#a08e7a'});}},
  seraph:{e:'wing',m:'holy',hit:({friends},b)=>{
    friends.forEach((a,i)=>{const k=b.hold(),z=b.pop(i*.05);b.pillar(b.at(a,0,.7),1,3.2,'#fff3b0',.5);for(const d of [-1,1])b.art('wing',b.at(a,d*.95*z,-.35),.85*z,{flip:d,turn:-d*.25*Math.sin(b.u*5),fill:'#fffdf0',k:.9*k});
      for(let j=0;j<4;j++){const v=clamp(b.u*1.3-j*.1);b.art('feather',b.at(a,Math.sin(v*6+j*2)*.7,-2.4+v*3),.27,{turn:Math.sin(v*6+j),fill:white,k:Math.sin(v*Math.PI)*2});}});}},
  censor:{e:'flame',m:'iron',mark:['scorch',2.8,'all'],hit:({foes},b)=>{
    foes.forEach((a,i)=>{const v=clamp(b.u/.1),k=b.hold(.55);b.art('diamond',b.at(a,0,-1.6*(1-v)-.1),1.15,{fill:v<1?'#ffd19a':'#ff5a34',k});b.art('flame',b.at(a,0,-1.6*(1-v)-.1),.55,{fill:'#2a0f0c',rim:null,k});if(v>=1){b.glow(a,1.9,.9*b.hold(.15));for(let j=0;j<3;j++)b.puff(b.at(a,(j-1)*.4,-.8-b.t*1.4),.7,.45*b.hold(.3),'#6b605c');}b.bits(a,4,1.2,'spark',{seed:i});});}},
  archon:{e:'wing',m:'spirit',fly:{shape:'spark',size:1,from:'sky'},mark:['holy',4.4,'ally'],hit:({p,q,friends},b)=>{
    friends.forEach((a,i)=>{b.pillar(b.at(a,0,.8),1.2,5,'#ffe27a',.85);b.ring(b.at(a,0,.8),1.3*b.pop(i*.04),.13,{k:b.hold()});b.art('ghost',b.at(a,0,.4-1.5*b.t),.65,{fill:'#fff8d8',k:.8*b.hold(.4)});b.ring(b.at(a,0,-1.5),.5,.1,{flat:.4,k:b.hold()});});
    for(const d of [-1,1])b.art('wing',b.at(p,d*1.5,-1.3),1.15*b.pop(),{flip:d,fill:'#fff3c4',k:.8*b.hold(.5)});b.art('spark',q,1.3*b.pop(),{fill:white,k:b.hold(.25)});b.glow(q,3,1-b.u*2);b.bits(q,8,2.3,'diamond');}},
  iselle:{e:'crown',m:'holy',mark:['holy',5,'self'],hit:({p,q,aim,foes,friends},b)=>{
    const k=b.hold(.55);b.art('crown',b.at(p,0,-2.2),1.35*b.pop(),{fill:'#ffd265',k});b.glow(b.at(p,0,-2.2),2.2,.6*k);for(const o of [-.55,-.18,.18,.55])b.streak(p,b.at(p,Math.cos(aim+o)*5.4*clamp(b.u/.12),Math.sin(aim+o)*4.2*clamp(b.u/.12)),.55,'#ffd265aa',b.hold(.15));
    foes.forEach((a,i)=>{b.art('diamond',b.at(a,0,-.1),.8*b.pop(.08),{fill:'#c9283f',k:b.hold(.45)});b.art('crown',b.at(a,0,-.1),.4*b.pop(.08),{fill:'#ffe9b0',rim:null,k:b.hold(.45)});});friends.forEach(a=>b.art('banner',b.at(a,.2,-1.55),.55*b.pop(.12),{fill:'#ffd265',k}));}},
  sera:{e:'sword',m:'feather',hit:({p,q,side},b)=>{
    b.slash(q,-.8,1.65,{w:.24,edge:'#ffffff'});if(b.u>.08)b.slash(q,.8,1.65,{w:.24,flip:-1,edge:'#ffffff'});b.art('sword',b.at(q,side*.2,-.2),1.15,{turn:side*(tau/4+.15),fill:white,k:b.hold(.2)});guard(b,p,'shield',.75);b.bits(q,6,1.5,'feather',{size:.18,color:white});}},
  cael:{e:'eye',m:'web',hit:({friends},b)=>{
    friends.forEach((a,i)=>{const k=b.hold(),o=b.at(a,0,-2.1),open=b.pop(i*.05);b.art('eye',o,1.05,{flat:Math.max(.05,Math.min(1,open)),fill:'#fff4ff',rim:'#a55fc0',k});b.disc(o,.3*open,k,'#a14fd0',1);b.disc(o,.13*open,k,'#1d0d2b',1);b.streak(o,b.at(a,0,.7),1.5,'#f8cdff66',.8*k);b.rise(a,5,'spark',{color:white,seed:i});});}},
  ilyra:{e:'eye',m:'spirit',mark:['rune',3.6],hit:({p,q,foes},b)=>{
    const o=b.at(b.lerp(p,q,.45),0,-2.1),k=b.hold(.5);b.glow(o,2.2,.55*k);b.disc(o,.95*b.pop(),k,'#160a26',1);b.ring(o,1*b.pop(),.16,{flat:1,k});b.ring(o,1.05*b.pop(),.09,{flat:1,start:3.6,sweep:1.4,color:white,k});
    foes.forEach((a,i)=>{const f=1-clamp((b.u-.15-i*.03)/.4);b.alpha(f,()=>{b.line([o,a],.36*f,'#4d1f86');b.line([o,a],.2*f,'#c396ff');b.line([o,a],.07*f,white);});b.glow(a,1.4,f);});}},
  garron:{e:'censer',m:'holy',mark:['holy',5,'self'],hit:({p,foes,friends,side},b)=>{
    const v=clamp(b.u/.3)*tau*1.1,r=2.1,k=b.hold(.45),pos=a=>b.at(p,Math.cos(a)*r,Math.sin(a)*r*.6-.2),a0=side>0?-2:-1;for(let i=1;i<9;i++)b.puff(pos(a0+v-i*.3),.75+i*.06,.42*k*(1-i/9),'#f3e3b8');
    const e=pos(a0+v);b.alpha(k,()=>b.line([p,e],.13,'#c7b489'));b.art('censer',e,.75,{turn:v*.3,fill:'#ffe3a4',k});b.glow(e,1.3,.7*k);foes.forEach((a,i)=>b.art('spark',a,.8*b.pop(.08+i*.03),{fill:white,k:b.hold(.3)}));friends.forEach(a=>guard(b,a,'shield',.75));}},
};
export const LOOKS=R;

// Follow-up silhouettes tell what the move does. The emblem, color and
// debris say whose it is.
const FOLLOW={
  strike:({q,side,look},b,n)=>{b.slash(q,side>0?-.55:3.7,1.25+.12*n,{w:.36});if(n>1&&b.u>.08)b.slash(q,side>0?.75:2.4,1.1,{w:.3,flip:-1});b.art(look.e,b.at(q,0,-1.35),.48*b.pop(),{k:b.hold(.4)});},
  volley:({p,foes,look},b,n)=>{foes.forEach((a,i)=>{b.dart(p,a,look.e,.46,{time:.2+i*.02,arc:.4+i*.2});if(b.u>.2){b.glow(a,1,.7*b.hold(.2));b.art(look.e,b.at(a,0,-.3),.6*b.pop(.2),{k:b.hold(.5)});}});if(n>2)b.ring(p,1,.1,{k:b.hold(.2)});},
  nova:({q,look},b,n)=>{const g=b.at(q,0,.45);b.ring(g,.3+(1.4+.3*n)*b.t,.28*(1-b.u),{k:b.hold(.3)});if(n>1)b.ring(g,.2+1.3*b.t,.1,{color:white,k:b.hold(.2)});for(let i=0;i<3+n;i++){const a=i*tau/(3+n)+.4,r=(1+.3*n)*b.t;b.art(look.e,b.at(g,Math.cos(a)*r,Math.sin(a)*r*.65-.3),.36,{k:b.hold(.3)});}},
  ward:({friends,p,look},b,n)=>{for(const a of friends.length?friends:[p]){b.disc(a,1.05*b.pop(),.18*b.hold(),undefined,1);b.ring(a,1.05*b.pop(),.13,{flat:1,k:b.hold()});for(let i=0;i<n;i++){const v=i*tau/n+b.u*2.5-1.57;b.art(look.e,b.at(a,Math.cos(v)*1.05,Math.sin(v)*1.05),.4*b.pop(i*.04),{k:b.hold()});}}},
  heal:({friends,p,look},b,n)=>{for(const a of friends.length?friends:[p]){b.glow(a,1.4,.55*b.hold(),'#9dffc4');b.ring(b.at(a,0,.6),.5+.6*b.t,.1,{k:b.hold(.3)});b.rise(a,3+2*n,look.e,{size:.25});const o=b.at(a,0,-1.2-b.t*.4);b.alpha(b.hold(.4),()=>{for(const [w,col] of [[.34,RIM],[.2,'#c9ffe0']]){b.line([b.at(o,0,-.32),b.at(o,0,.32)],w,col);b.line([b.at(o,-.32,0),b.at(o,.32,0)],w,col);}});}},
  hex:({foes,q,look},b,n)=>{for(const a of foes.length?foes:[q]){const r=1.5-.65*b.pop();b.ring(a,r,.11,{flat:1,k:b.hold(.5)});for(let i=0;i<=n;i++){const v=i*tau/(n+1)-b.u*4;b.art(look.e,b.at(a,Math.cos(v)*r,Math.sin(v)*r),.32,{turn:v,k:b.hold(.5)});}}},
};
const HEAVY=id=>CARDS[id].legendary?1.3:CARDS[id].role==='hero'?1.18:1;
const scaled=(id,scale)=>Math.min(62,Math.max(7.5,scale))*HEAVY(id);
// Real ground positions in the battle. The guide's flat stage has no depth.
const floor=(a,project,s)=>a.z===undefined?{x:a.x,y:a.y+.7*s}:project({x:a.x,z:a.z,y:.05});

export function paintCast(c,spell,age,scale,project,reduced=false,compact=false){
  const {unitId:id,source,targets,allies,tier=0,lesson=0,zone,splash}=spell,look=R[id],life=castLife(spell);
  if(!look||age<0||age>=life)return;
  const u=reduced?.3:age/life,s=scaled(id,scale)*(lesson?.8+lesson*.05:1+tier*.04);
  const p=project(source),foes=targets.map(project),friends=allies.map(project);
  const lead=foes[0]||friends[0]||p,side=lead.x<p.x?-1:1;
  const anchor=targets[0]||allies[0]||source;
  const e={p,q:lead,g:floor(anchor,project,s),foes,friends,side,look,aim:Math.atan2(lead.y-p.y,lead.x-p.x||.001)};
  c.save();c.lineCap=c.lineJoin='round';
  // Reduce Motion holds one clear frame, then fades it.
  if(reduced)c.globalAlpha*=.9*(1-(age/life)**2);
  const b=brush(c,s,SPECIALS[id].color,u,compact);
  if(zone)paintZone(b,zone,project);
  if(lesson){
    const style=spell.style;
    const main=style==='ward'||style==='heal'?friends[0]||p:lead;
    FOLLOW[style]?.(e,b,lesson);
    const [name,color]=DEBRIS[look.m];
    b.bits(main,4+lesson,1.2,name,{color,size:.17});
  }else{
    look.hit(e,b);
    // The rest of the crowd takes a visibly lighter hit.
    if(splash){
      const [name,color]=DEBRIS[look.m];
      splash.map(project).forEach((a,i)=>{b.glow(a,.9,.6-b.u);if(i<(compact?5:16))b.bits(a,3,.9,name,{color,size:.17,seed:i+3});});
    }
  }
  c.restore();
}

// The true reach of an area ability, drawn where the simulation measured it.
function paintZone(b,z,project){
  const {c}=b,k=b.hold(.12);
  c.beginPath();
  if(z.length){
    const w=z.width,nx=-z.dz*w,nz=z.dx*w,ex=z.x+z.dx*z.length,ez=z.z+z.dz*z.length;
    [[z.x+nx,z.z+nz],[ex+nx,ez+nz],[ex-nx,ez-nz],[z.x-nx,z.z-nz]].forEach(([x,y],i)=>{
      const p=project({x,z:y,y:.05});c[i?'lineTo':'moveTo'](p.x,p.y);});
  }else for(let i=0;i<28;i++){
    const a=i*tau/28,p=project({x:z.x+Math.cos(a)*z.r,z:z.z+Math.sin(a)*z.r,y:.05});
    c[i?'lineTo':'moveTo'](p.x,p.y);
  }
  c.closePath();
  b.alpha(.1*k,()=>{c.fillStyle=b.ink;c.fill();});
  b.alpha(.5*k,()=>{c.lineWidth=Math.max(1.2,.055*b.s);c.strokeStyle=b.ink;c.stroke();});
}

// The last .4s before release. A missile or meteor reaches the target on the
// same tick as its damage. Everyone else gathers their own debris inward.
export function paintWindup(c,id,k,source,target,scale,project,compact=false){
  const look=R[id];
  if(!look||k<0||k>1)return;
  const s=scaled(id,scale),p=project(source),[name,color]=DEBRIS[look.m];
  c.save();c.lineCap=c.lineJoin='round';
  const b=brush(c,s,SPECIALS[id].color,k,compact),fly=look.fly;
  if(fly&&target){
    const q=project(target),from=fly.from==='sky'?b.at(q,q.x<p.x?4.2:-4.2,-9):p;
    const start=fly.from==='sky'?0:.35,n=compact?1:fly.n||1;
    for(let i=0;i<n;i++){
      const v=clamp((k-start)/(1-start)-i*.08*(1-k));
      if(v<=0)continue;
      const w=fly.from==='sky'?v*v:v,off=(i-(n-1)/2)*.6*v;
      const pos=o=>{const a=b.lerp(from,q,o);a.y-=(4*o*(1-o)*(fly.arc||0)-off)*s;return a;};
      const a=pos(w),d=pos(Math.min(1,w+.03)),o=pos(Math.max(0,w-.03));
      if(fly.rope)b.line([p,a],.09,'#d9b98a');
      if(fly.fire){b.streak(pos(Math.max(0,w-.34)),a,fly.size*1.5,fly.fire+'bb');b.glow(a,fly.size*2,.9,fly.fire);}
      else b.streak(pos(Math.max(0,w-.2)),a,fly.size*.4,b.ink,.6);
      b.art(fly.shape,a,fly.size,{fill:fly.color||b.ink,turn:fly.spin?k*fly.spin+i:Math.atan2(d.y-o.y,d.x-o.x)+(fly.turn||0)});
    }
    // Falling shots warn where they will land.
    if(fly.from==='sky')b.ring(floor(target,project,s),1.7-.7*k,.09,{k:.8*k});
  }
  if(!fly||!target||k<.4){
    const n=compact?3:5;
    for(let i=0;i<n;i++){
      const a=i*tau/n+k*3,r=1.35*(1-k)+.25;
      b.art(name,b.at(p,Math.cos(a)*r,Math.sin(a)*r*.7-.2),.17,{fill:color,turn:a,k:k*1.5});
    }
    b.glow(p,1.1,.5*k);
  }
  c.restore();
}

// Decals sit under the troops, on the same layer as blood and craters.
const TINTED=new Set(['rune','puddle','holy']);
export function groundMarks(cast){
  const look=R[cast.unitId];
  if(!look)return [];
  let {mark}=look,where;
  if(cast.lesson){
    if(cast.style!=='nova')return [];
    mark=[{ice:'frost',leaf:'roots',wood:'roots',venom:'puddle',holy:'holy',spirit:'rune',web:'web'}[look.m]||'scorch',2+.4*cast.lesson];
  }
  if(!mark)return [];
  const [type,size]=mark;where=mark[2];
  const spots=where==='self'?[cast.source]:where==='ally'?cast.allies.slice(0,4):where==='all'?cast.targets.slice(0,5):cast.targets.slice(0,1);
  const zone=cast.zone,wide=zone?.r&&where!=='all'?Math.max(size,zone.r*1.9):size;
  return spots.map(p=>({type,size:wide,x:p.x,z:p.z,life:cast.lesson?3:6,tint:TINTED.has(type)?SPECIALS[cast.unitId].color:undefined}));
}
