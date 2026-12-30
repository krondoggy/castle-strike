import { CARDS } from './armies.js';
import { livery } from './mastery-colors.js';

// Colour, gilt embroidery and badge. The streamer below carries the
// commander's colour so opposing banners differ in a mirror match.
export const liveries={
  alliance:['#1b4dbe','#ffe399','M0-9 2-4 6-6 4-2 10 0 4 2 6 6 2 4 0 9-2 4-6 6-4 2-10 0-4-2-6-6-2-4Z'],
  horde:['#8d1a10','#ffb74b','M-10-9-5-7 1 8-4 4ZM-3-9 1-7 5 6 1 3ZM4-9 8-8 10 4 7 0Z'],
  undead:['#45246b','#72ffcf','M-8-3-5-7 0-9 5-7 8-3 7 3 4 4 3 9 1 6 0 9-1 6-3 9-4 4-7 3ZM-6-3-5 1-2 2-1 0ZM6-3 5 1 2 2 1 0Z'],
  grove:['#0c5431','#ccff83','M0 9-1 4Q-10 3-10-6-3-5-1 1-5-5 0-10 5-5 1 1 3-5 10-6 10 3 1 4Z'],
  storm:['#1b3157','#8cf7ff','M-1-9 8-9 2-2 8-2-6 10-2 2-8 2Z'],
  oath:['#841839','#ffda98','M0-10 3 0 0 10-3 0ZM-11-7-5-4-2 5-8 1-6 1-10-3-7-2ZM11-7 5-4 2 5 8 1 6 1 10-3 7-2Z'],
};
const devices=new Map();

// A soldier at the rear of the column retains the standard through combat.
// Hand it to the next soldier only when that bearer falls.
export function standardBearers(units,held){
  const bearers=Array(6),weights=Array(6).fill(Infinity);
  for(const u of units){
    const i=u.commander;
    if(!Number.isInteger(i)||i<0||i>=6||u.rosterId==='plan'||u.summonedBy||u.hp<=0||u.action==='dead')continue;
    const d=CARDS[u.unitId];
    if(!d||d.role==='flying'||d.role==='siege'||d.camp)continue; // No hired troop carries a crown's flag.
    const cost=held[i]===u.id?-Infinity:Math.abs(u.z)*.45+u.x*(i<3?1:-1)+(u.hero?8:0);
    if(cost<weights[i]){bearers[i]=u;weights[i]=cost;}
  }
  for(let i=0;i<6;i++)held[i]=bearers[i]?.id;
  return bearers;
}

function standard(c,faction,trim,t,lean,wind,banner){
  const [fabric,threadColor,mark]=liveries[faction];
  const cloth=banner?.cloth??fabric,thread=banner?.trim??threadColor;
  const lift=Math.sin(t)*(2+wind),tip=Math.sin(t-1)*(3+wind*2);
  c.lineJoin='round';c.strokeStyle='#271712';c.lineWidth=2.5;
  c.beginPath();c.moveTo(0,0);c.lineTo(0,-52);c.stroke();
  c.strokeStyle='#e6b55f';c.lineWidth=1.3;c.stroke();
  c.strokeStyle='#3e2419';c.fillStyle=thread;
  c.beginPath();c.moveTo(0,-58);c.lineTo(3,-52);c.lineTo(0,-49);c.lineTo(-3,-52);c.closePath();c.fill();c.stroke();
  c.translate(0,-48);
  c.beginPath();c.moveTo(0,24);
  c.bezierCurveTo(15,24+lift,19,28-lift,41,25+tip);
  c.bezierCurveTo(27,29+tip,18,32-lift,0,29);
  c.closePath();c.fillStyle=trim;c.fill();c.stroke();
  c.beginPath();c.moveTo(0,0);
  c.bezierCurveTo(15,lift,25,-lift,37,tip);
  if(faction==='horde'||faction==='storm'||faction==='undead')c.lineTo(28,11+tip);
  if(faction==='undead')c.lineTo(35,10+tip);
  if(faction==='grove'||faction==='oath')c.lineTo(43,11+tip);
  c.lineTo(37,22+tip);c.bezierCurveTo(25,22-lift,15,22+lift,0,22);c.closePath();
  c.fillStyle=cloth;c.fill();
  c.lineWidth=2.8;c.stroke();c.strokeStyle=thread;c.lineWidth=1.2;c.stroke();
  if(lean)return;
  c.clip();
  c.fillStyle='#10072177';c.fillRect(0,0,3,26);c.fillRect(24,-2,4,28);
  c.fillStyle='#fff6c735';c.fillRect(4,-3,3,27);c.fillRect(20,-3,2,28);
  c.translate(15.5,11+lift*.27);
  if(!devices.has(faction))devices.set(faction,new Path2D(mark));
  c.fillStyle=thread;c.fill(devices.get(faction),'evenodd');
}

export function paintStandards(field,units,colors,held){
  const scale=field.viewWidth/field.width;
  if(scale<3.5||field.editing||field.baseOnly)return;
  const c=field.ink,placed=[];
  for(const u of standardBearers(units,held)){
    if(!u)continue;
    const p=field.project(u.x,u.z,field.groundHeight(u.x,u.z)+1.6);
    if(p.x< -80||p.x>field.viewWidth+80||p.y<0||p.y>field.viewHeight+110)continue;
    const size=Math.min(1.65,Math.max(.35,scale/18))*(u.formed?1:.83),dir=u.team==='player'?-1:1;
    const x=p.x+dir*scale*.49,y=p.y-(u.hero?scale*1.26:0);
    const tx=x+dir*size*19,ty=y-size*37;
    if(placed.some(q=>Math.abs(q.x-tx)<size*40&&Math.abs(q.y-ty)<size*28))continue;
    placed.push({x:tx,y:ty});
    const wind=field.reducedMotion?0:field.weather?.gust??0;
    const t=field.reducedMotion?0:field.time*6+u.commander*1.23+wind*.78;
    c.save();c.translate(x,y);c.scale(size*dir,size);
    c.rotate(-.07-.048*wind+(u.action==='walk'?Math.sin(t*1.7)*.039:0));
    standard(c,CARDS[u.unitId].faction,colors[u.commander],t,scale<5,wind,
      u.commander===0&&field.frontier?livery.banner:null);
    c.restore();
  }
}
