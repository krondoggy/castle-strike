import { CARDS } from './armies.js';
import { ease } from '../src/render-motion.js';
import { DUEL_SKILLS } from './duel-skills.js';
import { ALTERNATES } from './alternate-ultimates.js';

const tau=2*Math.PI;
const co=Math.cos,si=Math.sin;
const hues={
  paladin:'#ffd65c',blademaster:'#ff5118',deathknight:'#3df5ad',sylva:'#a0fa4b',tor:'#6aeaff',iselle:'#ffa8c9',
  bastion:'#ffdf79',rage:'#ff4c17',feast:'#44ffa2',bloom:'#a6ff6a',tempest:'#94efff',sanctuary:'#ffd2a6',
};
function jewel(c,x,y,w,h){
  c.beginPath();c.moveTo(x,y-h);c.lineTo(x+w,y);c.lineTo(x,y+h);c.lineTo(x-w,y);c.closePath();c.fill();
}
function arc(c,p,r,start=0,end=tau){
  c.beginPath();c.ellipse(p.x,p.y,r,r*.66,0,start,end);c.stroke();
}
function fork(c,a,b,s,color,thin){
  const dx=b.x-a.x,dy=b.y-a.y;
  c.beginPath();c.moveTo(a.x,a.y);
  for(let i=1;i<8;i++){
    const d=si(4.1*i+b.x*.2)*s*.31;
    c.lineTo(a.x+dx*i/8+d,a.y+dy*i/8+(i%2?d:-d));
    if(i===4&&!thin){
      const p=a.x+dx*.5+d,q=a.y+dy*.5-d;
      c.lineTo(p+s*.74,q+s*.21);c.lineTo(p+s*.65,q+s*.38);c.lineTo(p+s*1.32,q+s*.61);
      c.moveTo(p,q);
    }
  }
  c.lineTo(b.x,b.y);c.lineWidth=s*(thin?.145:.31);c.strokeStyle=color+'77';c.stroke();
  c.lineWidth=Math.max(1,s*(thin?.055:.102));c.strokeStyle='#efffff';c.stroke();
}
function shield(c,p,r,color){
  c.save();c.translate(p.x,p.y);c.scale(r,r);
  c.beginPath();c.moveTo(0,-1.2);c.lineTo(.89,-.74);
  c.quadraticCurveTo(.92,.47,0,1.12);c.quadraticCurveTo(-.92,.47,-.89,-.74);c.closePath();
  c.fillStyle=color+'45';c.fill();
  c.strokeStyle=color;c.lineWidth=.11;c.stroke();c.fillStyle='#fff8cb';jewel(c,0,-.07,.24,.66);
  c.restore();
}
function flower(c,b,r,t,color,compact){
  c.save();c.translate(b.x,b.y);c.rotate(t);c.scale(r,r);
  c.fillStyle=color+'ba';c.strokeStyle='#e5ffae';c.lineWidth=.036;
  for(let i=0;i<6;i++){
    c.rotate(tau/6);
    c.beginPath();c.moveTo(.08,0);c.quadraticCurveTo(.58,-.49,1,.05);
    c.quadraticCurveTo(.66,.4,.08,0);c.fill();c.stroke();
  }
  c.fillStyle='#fff49a';jewel(c,0,0,.26,.26);c.restore();
  if(!compact){
    for(let i=0;i<3;i++)jewel(c,b.x+si(i*2.6+t)*r,b.y-r*((t+i/3)%1)*2,r*.08,r*.15);
  }
}
function soul(c,a,b,s,t,color,compact,alt){
  // Quadratic Bézier path shared by the tether and the soul riding along it.
  const x=(b.x+a.x)*.5+s*(alt?1.4:-1.4),y=Math.min(a.y,b.y)-2.75*s;
  if(!compact){
    c.strokeStyle=color+'70';c.lineWidth=s*.16;
    c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(x,y,b.x,b.y);c.stroke();
  }
  for(let j=0;j<(compact?1:5);j++){
    const u=Math.max(0,t-.03*j),v=1-u,px=v*v*a.x+2*v*u*x+u*u*b.x,py=v*v*a.y+2*v*u*y+u*u*b.y;
    const r=s*(.25-j*.041);
    c.fillStyle=j?color:'#d7fff6';
    c.beginPath();c.arc(px,py,r,0,tau);c.fill();
  }
}
function wings(c,p,s,t,color){
  for(const d of [-1,1]){
    c.save();c.translate(p.x,p.y);c.scale(d*s,s);c.rotate(-.22*si(t*Math.PI));
    for(let i=0;i<5;i++){
      const x=2.55-i*.31,y=-2.5+i*.77;
      c.beginPath();c.moveTo(.19,.51);c.quadraticCurveTo(.35,y+.45,x,y);
      c.quadraticCurveTo(x-.72,y+1.08,.19,.51);c.closePath();
      c.fillStyle=i%2?color+'9e':'#fff2b8ae';c.fill();
      c.strokeStyle='#ffeec8';c.lineWidth=.044;c.stroke();
    }
    c.restore();
  }
}
function thorns(c,b,r,t){
  c.save();c.translate(b.x,b.y);c.scale(r,r);
  for(const d of [-1,1]){
    c.beginPath();c.moveTo(d*1.1,1);
    c.bezierCurveTo(-d*.1,.82,d*1.2,-.85,d*.08,-1.2-t);
    c.quadraticCurveTo(d*.39,-.35,d*.9,-.22);c.lineTo(d*.53,-.29);
    c.quadraticCurveTo(d*.46,.44,d*1.1,1);c.fillStyle='#79902d';c.fill();
    c.strokeStyle='#d6ff8f';c.lineWidth=.075;c.stroke();
  }
  c.restore();
}

export function drawSignature(f,e,k,s,compact){
  const c=f.ink,ultimate=e.id==='ultimate',key=ultimate&&!e.alternate?e.source.unitId:e.id;
  const spell=e.alternate?ALTERNATES[e.source.unitId]:DUEL_SKILLS[e.source.unitId]?.[ultimate?'r':e.id];
  const color=hues[key]||spell?.color;
  if(!color)return;
  const t=f.reducedMotion?.46:ease(k/.77);
  const point=(snapshot,h=1.48)=>{
    // A missile-free spell follows its recipients, including a newly
    // marched shield moving away from the launch line. Fallen sources
    // stay pinned to the original death position.
    const live=f.contacts.previous.get(snapshot.id);
    const u=live?.hp>0?live:snapshot;
    return f.project(u.x,u.z,f.groundHeight(u.x,u.z)+(CARDS[u.unitId]?.role==='flying'?5.4:h));
  };
  const a=point(e.source,ultimate?2.8:1.85);
  const base=point(e.source,.12),r=s*(.35+.65*ease(t*4+.28));
  c.save();
  c.globalAlpha=(ultimate?.96:.87)*Math.min(1,(1-k)*2.3);
  c.lineJoin='round';c.lineCap='round';c.lineWidth=s*.11;c.strokeStyle=color;c.fillStyle=color;
  if(ultimate){
    const spread=s*(1.15+t*2.1),h=s*(compact?1.3:2.2);
    c.strokeStyle=color+'cf';arc(c,base,spread);
    if(!compact){
      const halo=c.createRadialGradient(a.x,a.y,0,a.x,a.y,h);
      halo.addColorStop(0,color+'76');halo.addColorStop(1,color+'00');
      c.fillStyle=halo;c.fillRect(a.x-h,a.y-h,h*2,h*2);c.fillStyle=color;
      for(let i=0;i<8;i++){
        const q=tau*i/8+t;const x=base.x+co(q)*spread,y=base.y+si(q)*spread*.66;
        jewel(c,x,y,s*.11,s*.24);
      }
    }
  }
  if(key==='paladin'){
    const sun={x:a.x,y:a.y-1.65*s};
    c.strokeStyle=color;c.lineWidth=s*.135;
    c.beginPath();c.arc(sun.x,sun.y,.74*r,0,tau);c.stroke();
    c.fillStyle='#fff5bd';jewel(c,sun.x,sun.y,.47*r,.62*r);
    for(let i=0;i<12;i++){
      const q=i*tau/12+t,d=(i%2?1.23:1.65)*r;
      c.beginPath();c.moveTo(sun.x+co(q)*r*.91,sun.y+si(q)*r*.91);
      c.lineTo(sun.x+co(q)*d,sun.y+si(q)*d);c.stroke();
    }
    c.strokeStyle=color+'8c';arc(c,base,s*(.8+t*7.2));
  }else if(key==='blademaster'){
    for(let i=0;i<3;i++){
      const q=t*tau*1.5+i*tau/3,d=s*(1.3+3.7*t);
      c.lineWidth=.52*s;c.strokeStyle='#ee331690';arc(c,a,d,q,q+1.85);
      c.lineWidth=.18*s;c.strokeStyle='#ffb039';arc(c,a,d,q+.3,q+1.85);
      c.lineWidth=.086*s;c.strokeStyle='#fffba2';arc(c,a,d,q+.99,q+1.85);
    }
  }else if(key==='iselle'){
    wings(c,a,r*1.13,t,color);
    c.strokeStyle='#ffe69d';arc(c,{x:a.x,y:a.y-r*1.42},r*.62);
  }else if(key==='bastion')shield(c,a,r,color);
  else if(key==='rage'){
    c.strokeStyle=color;c.lineWidth=.17*s;
    for(let i=-1;i<=1;i++){
      const x=a.x+i*.39*s,y=a.y-(.31+t)*s;
      c.beginPath();c.moveTo(x-s*.3,y+.5*s);c.lineTo(x+s*.17,y-.48*s);c.stroke();
    }
  }
  const limit=Math.min(e.targets.length,compact?(ultimate?5:2):ultimate?10:5);
  for(let i=0;i<limit;i++){
    const target=e.targets[i],b=point(target),ally=target.team===e.source.team;
    if(key==='paladin'||key==='sanctuary'){
      shield(c,b,r*.78,color);
      if(key==='sanctuary'&&!compact)wings(c,b,r*.53,t,color);
    }else if(key==='iselle'){
      const h=s*(4+t*3),g=c.createLinearGradient(b.x,b.y,b.x,b.y-h);
      g.addColorStop(0,'#fff7b8ab');g.addColorStop(.52,'#ffadc75c');g.addColorStop(1,'#ffadc700');
      c.fillStyle=g;c.fillRect(b.x-r*.46,b.y-h, r*.92,h);
      c.fillStyle='#ffe697';jewel(c,b.x,b.y-s*.8,.28*r,1.15*r);
    }else if(key==='tor'||key==='tempest'){
      const from=key==='tor'?{x:b.x+s*(i%2?1.4:-1.4),y:b.y-s*9}:a;
      fork(c,from,b,s,color,compact||!ultimate);
      if(key==='tor'&&!compact)fork(c,a,b,s,color,true);
    }else if(key==='deathknight'||key==='feast'){
      const inward=key==='deathknight'&&!ally;
      soul(c,inward?b:a,inward?a:b,s,t,color,compact,i%2===0);
    }else if(key==='sylva'&&!ally)thorns(c,b,r,t);
    else if(key==='sylva'||key==='bloom')flower(c,b,r,t,color,compact);
    else if(key==='blademaster'){
      c.fillStyle='#ffc87b';jewel(c,b.x,b.y,r*.18,r*.75);
    }else if(spell){
      // Follow the frozen cast snapshots. These flashes never move a troop
      // or create another projectile in the simulation.
      if(ally){
        if(spell.shield)shield(c,b,r*.78,color);
        else if(spell.heal||spell.grace)flower(c,b,r*.83,t,color,compact);
        else shield(c,b,r*.78,color);
      }else if(spell.arc||/lightning|thunder|storm/i.test(spell.name)){
        fork(c,ultimate?{x:b.x+s*.86,y:b.y-s*6}:a,b,s,color,compact);
      }else if(spell.kind==='ring'){
        c.strokeStyle=color;
        c.lineWidth=s*(1-t)*.34+.8;
        arc(c,b,r*(.35+t)*(ultimate?1.72:1.15));
        c.fillStyle='#fffae8';jewel(c,b.x,b.y,r*.17,r*(ultimate?1.13:.73));
      }else{
        const travel=Math.min(1,t*1.42);
        const x=a.x+(b.x-a.x)*travel,y=a.y+(b.y-a.y)*travel;
        c.lineWidth=Math.max(1,s*.15);c.strokeStyle=color+'ae';
        c.beginPath();c.moveTo(a.x,a.y);c.lineTo(x,y);c.stroke();
        c.fillStyle='#fffde6';jewel(c,x,y,r*.25,r*.41);
      }
      if(spell.root&&!ally&&!compact)thorns(c,b,r*.82,t);
    }
  }
  c.restore();
}
