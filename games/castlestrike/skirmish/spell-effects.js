import { EXPANSION } from '../src/recruits.js';
import { LESSONS, SPECIALS } from './specials.js';

const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=n=>Math.max(0,Math.min(1,n));
// Coordinates are projected from the actual recipients, including flying units.
// The guide calls this same artist with an isolated stage and a sample target.
export function paintCast(c,spell,age,scale,project,reduced=false,compact=false){
  const {unitId:id,source,targets,allies,tier=0,lesson=0}=spell;
  const life=lesson?.66:.86;
  if(age<0||age>=life)return;
  const style=lesson&&(spell.style||LESSONS[id]?.[lesson-1]?.style);
  const p=project(source),foes=targets.map(project),friends=allies.map(project);
  const aid=style==='heal'||style==='ward';
  const q=(aid&&friends[0])||foes[0]||friends[0]||p;
  const ink=SPECIALS[id].color;
  const s=Math.min(62,Math.max(5.6,scale))*(lesson?.84+lesson*.08:1+tier*.054);
  const u=age/life,t=1-(1-u)**3;
  const side=p.x>q.x?-1:1;
  c.save();c.globalCompositeOperation='lighter';
  c.globalAlpha=(1-u*u)*.88;c.lineCap='round';c.lineJoin='round';
  function stroke(width,color=ink){
    c.strokeStyle=color;c.lineWidth=Math.max(.65,s*width);c.stroke();
  }
  function arc(a,r,y=1,start=0,sweep=tau,width=.09){
    c.beginPath();c.ellipse(a.x,a.y,r*s,r*s*y,0,start,start+sweep);
    stroke(width);
  }
  const at=(a,x,y)=>({x:a.x+x*s,y:a.y+y*s});
  const lerp=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
  function path(points,width=.105,color=ink){
    c.beginPath();c.moveTo(points[0].x,points[0].y);
    for(const a of points.slice(1))c.lineTo(a.x,a.y);
    stroke(width,color);
  }
  function flare(a,r){
    const radius=r*s,light=c.createRadialGradient(a.x,a.y,0,a.x,a.y,radius);
    light.addColorStop(0,'#fff4dcd6');light.addColorStop(.24,ink+'84');light.addColorStop(1,ink+'00');
    c.fillStyle=light;c.fillRect(a.x-radius,a.y-radius,2*radius,2*radius);
  }
  function burst(a,n,r,offset=0){
    for(let j=0;j<n;j++){
      const theta=j*tau/n+offset,dx=Math.cos(theta)*r,dy=Math.sin(theta)*r;
      path([at(a,dx*t*.6,dy*t*.6),at(a,dx*(t+.17),dy*(t+.17))],.079);
    }
  }
  function beam(a,b,n=1,bow=0){
    for(let i=0;i<n;i++){
      const shift=(i-(n-1)/2)*.37;
      const head=lerp(a,b,clamp(.47+t*1.48));
      c.beginPath();c.moveTo(a.x,a.y);
      c.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+(shift*3-bow)*s,head.x,head.y+shift*s);
      stroke(.086);flare(head,.42);
    }
  }
  // A volley of real shafts on a shallow arc. Paint them solid, so several
  // archers casting together never wash the fight out in light.
  function arrows(a,b,n=1,bow=1){
    c.save();c.globalCompositeOperation='source-over';
    const flight=clamp(u/.52);
    c.globalAlpha=1-clamp((u-.6)/.4)**2;
    for(let i=0;i<n;i++){
      const shift=(i-(n-1)/2)*.62*s;
      const point=v=>({x:mix(a.x,b.x,v),y:mix(a.y,b.y,v)+shift*v-4*v*(1-v)*bow*s});
      const tip=point(flight),behind=point(Math.max(0,flight-.03)),ahead=point(Math.min(1,flight+.03));
      const angle=Math.atan2(ahead.y-behind.y,ahead.x-behind.x);
      if(!reduced&&flight<1){
        const tail=point(Math.max(0,flight-.2)),fade=c.createLinearGradient(tail.x,tail.y,tip.x,tip.y);
        fade.addColorStop(0,ink+'00');fade.addColorStop(1,ink+'9c');
        c.beginPath();c.moveTo(tail.x,tail.y);c.lineTo(tip.x,tip.y);stroke(.1,fade);
      }
      c.save();c.translate(tip.x,tip.y);c.rotate(angle);c.scale(s*.84,s*.84);
      c.fillStyle='#6d4025';c.fillRect(-1.15,-.045,1.05,.09);
      c.fillStyle='#f6f3e4';c.beginPath();c.moveTo(.14,0);c.lineTo(-.24,-.14);c.lineTo(-.24,.14);c.fill();
      c.fillStyle=ink;
      for(const d of [-1,1]){c.beginPath();c.moveTo(-.84,0);c.lineTo(-1.24,d*.17);c.lineTo(-1.1,0);c.fill();}
      c.restore();
    }
    c.restore();
  }
  function slash(a,angle,r=1.38){
    const x=r*Math.cos(angle),y=r*Math.sin(angle);
    c.beginPath();c.moveTo(a.x-x*s,a.y-y*s);
    c.quadraticCurveTo(a.x-y*s*.36,a.y+x*s*.36,a.x+x*s,a.y+y*s);stroke(.165*(1-u));
  }
  function dots(a,n,r){
    for(let i=0;i<n;i++){
      const theta=i*2.4+u*1.4;
      arc(at(a,r*Math.cos(theta)*t,r*Math.sin(theta)*t*.61-u),.05+.16*(i%4)/4);
    }
  }
  function bolt(a,b){
    const points=[a];
    for(let i=1;i<8;i++)points.push(at(lerp(a,b,i/8),.24*Math.sin(43*i+u*24),.26*Math.cos(i*9+u*31)));
    path([...points,b],.119);
  }
  function ward(a){
    const h=.79+.36*t;
    path([[-.73,-.57],[0,-.84],[.73,-.57],[.61,.31],[0,.9],[-.61,.31],[-.73,-.57]].map(([x,y])=>at(a,x*h,y*h)),.11);
    path([at(a,0,-.43),at(a,0,.45)]);path([at(a,-.34,-.07),at(a,.34,-.07)]);
  }
  if(reduced){arc(q,.91,.55);c.restore();return;}
  if(!compact)flare(q,1.14*(1-u)+.32);
  // Follow-ups keep the unit's color. The silhouette tells what happened
  // even at phone scale. Smaller impacts mark the other actual recipients.
  if(lesson&&style){
    const accent=aid?'#bbffe0':'#ffe8be';
    for(const a of friends)if(a!==q)arc(a,.48+t*.46,.52);
    for(const a of foes)if(a!==q&&style!=='volley')slash(a,-side*.9,.58);
    switch(style){
      case 'strike':
        if(!compact)path([lerp(p,q,t),q],.07,accent);
        slash(q,side*(.42+lesson*.28),.97+t*.52);
        if(lesson>=2)slash(q,-side*1.12,.82);
        if(!compact)burst(q,3+lesson,1.13,u);
        break;
      case 'volley':
        for(const a of foes){
          const head=lerp(p,a,clamp(2*t)),tail=lerp(p,a,clamp(t*1.35-.26));
          const length=Math.hypot(a.x-p.x,a.y-p.y)||1;
          const dx=(a.x-p.x)/length,dy=(a.y-p.y)/length;
          path([tail,head],.1);
          path([at(head,-.45*dx+.26*dy,-.45*dy-.26*dx),head,
            at(head,-.45*dx-.26*dy,-.45*dy+.26*dx)],.11,accent);
        }
        break;
      case 'nova':
        arc(q,.32+t*(1.4+.24*lesson),.54,0,tau,.17*(1-u));
        if(!compact)arc(q,.27+t*1.13,.54);
        burst(q,compact?4:5+lesson*2,1.55,.38);
        break;
      case 'ward':
        ward(q);
        if(!compact)for(let j=0;j<lesson;j++){
          const y=-.84-.25*j-.31*t;
          path([at(q,-.31,y),at(q,0,y-.16),at(q,.31,y)],.065,accent);
        }
        break;
      case 'heal':{
        const a=at(q,0,.22-t*1.12);
        arc(q,.55+.54*t,.42);
        path([at(a,0,-.42),at(a,0,.42)],.18,accent);
        path([at(a,-.42,0),at(a,.42,0)],.18,accent);
        if(!compact)dots(q,3+lesson,1.07);
        break;
      }
      case 'hex':{
        const r=1.28-t*.61;
        path([at(q,-r,0),at(q,0,-r),at(q,r,0),at(q,0,r),at(q,-r,0)],.11);
        arc(q,.23,.95);
        if(!compact)for(let j=0;j<=lesson;j++)arc(q,r+.22,.95,t*3+j*tau/(lesson+1),.8);
        break;
      }
    }
    c.restore();return;
  }
  const unit=EXPANSION[id];
  if(unit){
    const n=unit.index, size=unit.hero?1.45:1;
    for(const a of foes){
      if(unit.faction==='storm'){
        bolt(at(a,.56*side,-3.2),a);bolt(p,a);burst(a,5+n%5,1.43,t);
      }else if(unit.faction==='grove'){
        beam(p,a,1,1);dots(a,6+n%4,1.32);arc(a,1.2*t,.42);
        for(let j=-1;j<=1;j++)path([at(a,j*.77,.33),at(a,j*.43,-.52*t),at(a,j*.87,-1.38*t)]);
      }else if(unit.faction==='oath'){
        beam(at(a,0,-3.4),a,2);burst(a,8+n%3,1.86,t);arc(a,size*t,.49);
      }else if(id==='engineer'){beam(p,a,2,.8);burst(a,11,1.4);}
      else{slash(a,-1.22);arc(a,1.31,.84,t*5,4.4);}
    }
    for(const a of friends){
      if(unit.faction==='oath')ward(a);
      if(unit.faction==='grove')dots(a,8,1.31);
      beam(p,a,1,1.33);arc(a,t*1.21,.58,u*6,4.8);
    }
    if(id==='drummer'||unit.role==='siege'||unit.hero)for(let j=1;j<=3;j++)arc(p,size*t*j,.5);
  }
  switch(id){
    case 'aurelia':
      arc(p,.91,.94,side>0?-1.4:1.74,2.8);
      beam(p,at(q,side*1.6,0),2);foes.forEach(a=>burst(a,6,1.1));break;
    case 'cassian':
      slash(q,1.55,1.9);arc(q,2.1*t,.44);foes.forEach(a=>burst(a,7,1.1,t));break;
    case 'varka':
      foes.forEach(a=>{flare(a,1.22);dots(a,8,1.05);beam(a,at(a,side*.4,-1.75*t),2);});
      friends.forEach(a=>arc(a,.92,.46));break;
    case 'drogan':
      friends.forEach(ward);beam(p,q);burst(q,6,1.32);break;
    case 'nyxara':
      arc(q,2.2*t,.46);
      foes.forEach(a=>{for(const d of [-1,1])path([at(a,.41*d,.38),at(a,.26*d,-1.8*t),at(a,0,.23)]);});break;
    case 'vargul':
      slash(q,side*1.25,1.52);beam(q,p,2,.95);flare(lerp(q,p,t),.91);break;
    case 'faelan':
      for(const d of [-1,1])path([p,at(p,d*.85,-.42),at(p,d*1.34,-1.45*t),at(p,d*1.04,-1.21*t)]);
      foes.forEach(a=>burst(a,6,1.3));break;
    case 'linnet':
      foes.forEach(a=>{beam(p,a,1,.65);arc(a,1.2-.61*t,.45);dots(a,5,.87);});break;
    case 'astrid':
      foes.forEach(a=>{bolt(at(a,-side,-3.6),a);burst(a,5,1.64);});break;
    case 'orrin':
      for(let j=1;j<3;j++)arc(p,1.5*j*t,.52);
      foes.forEach(a=>path([at(a,-.6,0),at(a,0,-.78),at(a,.6,0),at(a,0,.78),at(a,-.6,0)]));break;
    case 'sera':
      ward(p);beam(p,q);slash(q,-side*.65);slash(q,side*.65);break;
    case 'cael':
      friends.forEach(a=>{beam(at(a,0,-2.43),a);arc(at(a,0,-1.15*t),.79,.35);dots(a,5,.97);});break;
    case 'colossus':
      beam(p,q,3,.35);burst(q,14,2.45);arc(q,2.8*t,.48);arc(q,2.1*t,.48);break;
    case 'mammoth':
      for(const d of [-1,1])path([at(p,0,d*.66),at(q,0,d*1.3*t),at(q,-side*1.45*t,d*1.75*t)],.19);
      foes.forEach(a=>burst(a,6,1.15));break;
    case 'titan':
      for(let j=0;j<3;j++)arc(p,(1+j*.6)*t,.55,-u*4+j*2,4);
      foes.forEach(a=>{slash(a,-1.4,.8);beam(a,p,1,1.1);});break;
    case 'worldtree':
      friends.forEach(a=>{beam(p,a,1,1.6);dots(a,6,1.4);});
      foes.forEach(a=>{for(const d of [-1,1])path([at(a,d*.64,.55),at(a,d*.22,-.65*t),at(a,d*.6,-1.5*t)],.13);});break;
    case 'leviathan':
      foes.forEach((a,i)=>{bolt(i?foes[i-1]:at(a,-side,-4),a);flare(a,.85);arc(a,1.3*t,.54);});break;
    case 'archon':
      beam(p,q,2,.92);
      friends.forEach(a=>{beam(at(a,0,-4),a);ward(a);arc(at(a,0,-2*t),.88,.38);});break;
    case 'footman':arc(q,.28+1.1*t);burst(q,8,1.7);break;
    case 'archer':foes.forEach(a=>arrows(p,a,foes.length===1?3:1));break;
    case 'spearman':beam(p,at(q,side*1.25,0));foes.forEach(a=>slash(a,-1.12,.62));break;
    case 'knight':for(const d of [-1,1])beam(at(p,0,d*.45),at(q,side*.91,d*t),1,.16);burst(q,5,1.3);break;
    case 'priest':beam(p,q,1,1.6);ward(q);arc(q,1.35,.94,-u*5,3.2);break;
    case 'mage':beam(at(q,-1.8,-4.1),q,3);burst(q,12,2);arc(q,2.44*t,.48);break;
    case 'ballista':beam(p,q,1);path([at(q,-side*.8,-.55),q,at(q,-side*.8,.55)],.24);burst(q,6,1.5);break;
    case 'gryphon':foes.forEach(a=>{bolt(at(a,.12,-3.55),a);arc(a,1,.48);});break;
    case 'paladin':friends.forEach(a=>{arc(a,.87,.45);beam(a,at(a,0,-1.64*t));});burst(p,12,2.25,u);break;
    case 'grunt':slash(q,side*.93);slash(q,-side*1.03,.87);break;
    case 'headhunter':beam(p,q,1,1.26);foes.forEach(a=>dots(a,7,1.26));break;
    case 'raider':for(const d of [-1,1])path([at(q,-.94,d*(.8-t*.3)),at(q,-.43,d*.16),at(q,-.18,d*.61),at(q,.39,d*.13),at(q,.87,d*.84)]);break;
    case 'shaman':friends.forEach(a=>{beam(p,a,1,1);arc(a,.41+.65*t,.68,-u*8,4.6);});break;
    case 'ironmaw':slash(q,-1.54,1.6);for(const d of [-1,1])path([q,at(q,d*.53*t,-.31),at(q,d*t,.09),at(q,d*t*1.42,-.38)]);break;
    case 'demolisher':foes.forEach((a,i)=>{beam(at(a,-side*1.45,-3-i%2),a);burst(a,7,1.24);flare(a,1.5);});break;
    case 'tauren':bolt(p,at(q,side*2,.51));for(let j=1;j<=3;j++)arc(at(q,j*side*.57,0),t*j*.56,.48);break;
    case 'wyvern':foes.forEach(a=>{beam(p,a,1,.47);dots(a,4,.84);path([a,at(a,0,1.7*t)]);});break;
    case 'blademaster':for(let i=0;i<3;i++)arc(p,1.22+i*.42,.58,8*t+i*2,4.35,.18-i*.027);break;
    case 'ghoul':for(let i=-1;i<=1;i++)slash(at(q,i*.39,0),-side*1.05,.84);flare(lerp(q,p,t),.55);break;
    case 'skeleton':ward(p);for(let j=-1;j<=1;j++)arc(at(p,0,j*.36),.86,.38,.4,2.36);break;
    case 'cryptfiend':foes.forEach(a=>{for(let j=1;j<=3;j++)arc(a,.39*j,.88);for(let i=0;i<4;i++)slash(a,i*.79,1.15);});break;
    case 'necromancer':beam(q,p,2,-.66);friends.forEach(a=>{flare(lerp(p,a,t),.63);arc(a,.67,.5,u*9,3.8);});break;
    case 'banshee':for(let j=0;j<4;j++)arc(lerp(p,q,clamp(t-j*.14)),.5+t*1.25-j*.13,1,side>0?-.94:2.2,1.88);break;
    case 'abomination':arc(p,2.7*t,.55);dots(p,14,2.87);foes.forEach(a=>flare(a,.88));break;
    case 'graveengine':for(let j=0;j<3;j++)arc(q,.4+2.1*t-j*.18,.56);path([at(q,0,-1.5),at(q,0,.61)]);burst(q,5,1.8,1);break;
    case 'frostwyrm':beam(p,q,3);foes.forEach(a=>{for(let i=-1;i<=1;i++)path([at(a,i*.61,.71),at(a,i*.4,-1.45*t),at(a,i*.61+.36,.7)]);});break;
    case 'deathknight':foes.forEach(a=>{beam(a,p,1,-.85);flare(lerp(a,p,t),.83);});arc(p,1.81,.7,t*5,4.92,.22);break;
  }
  c.restore();
}
