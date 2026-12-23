import { CARDS, front } from './armies.js';
import { CAPACITY, FILES, RANKS, centerOf, fileOf, rankOf, position } from './board.js';

export const FORMATIONS={
  alliance:{name:'Sunwall',text:'Line up archers, casters and siege behind infantry for shields.'},
  horde:{name:'Twin Fangs',text:'Pair troops along the outer flanks to trigger Pack Hunt.'},
  undead:{name:'Grave Host',text:'Gather around the center to share Soul Harvest heals.'},
  grove:{name:'Briar Crescent',text:'Curve the wings forward with healers inside the arc.'},
  storm:{name:'Thunder Screen',text:'Stagger the front and leave firing lanes for storm casters.'},
  oath:{name:'Vowguard Diamond',text:'Close ranks around the center to share Last Vow shields.'},
};

// Choose a footprint first, then fit the commander’s own troops to it.
// Stable slot order breaks ties so free placement and replays give the
// same result. A guide square fits even the largest siege engine.
const cells=Array.from({length:CAPACITY},(_,i)=>i);
const middle=(FILES-1)/2;
const offset=i=>Math.abs(fileOf(i)-middle);
const depth=i=>RANKS-1-rankOf(i);
const forward=(a,b)=>depth(a)-depth(b)||offset(a)-offset(b)||a-b;
// Separate the infantry files so a single splash cannot break the whole wall.
const lanes=[1,8,4,5,0,9,3,6,2,7];
const course=score=>cells.slice().sort((a,b)=>score(a)-score(b)||forward(a,b));
const origin=position(0,4*RANKS+6);
const host=course(i=>{
  const p=position(0,i);
  return (p.x-origin.x)**2+(p.z-origin.z)**2;
});
// Keep the center together. A diamond of five gives the back rank
// enough reach to share Last Vow with the front.
const diamond=course(i=>{
  const x=Math.abs(rankOf(i)-7),z=Math.abs(fileOf(i)-4);
  return x*1.2+z;
});
const crescent=course(i=>{
  const wing=offset(i)-.5;
  const arc=5+Math.min(3,wing);
  // Fill the inner arc first so the line stays close to its healers.
  const delta=arc-rankOf(i);
  return (delta<0?6-delta:delta)*2+wing*3;
});
const screen=course(i=>{
  // A one-square stagger in successive files, with a gap for ranged fire.
  const line=depth(i)-fileOf(i)%2;
  const priority=[0,3,1,5,2,7,4,9,6,8,-1].indexOf(line);
  return priority*6+[8,4,0,6,2,3,7,1,5,9][fileOf(i)]/2;
});
const firingLine=screen.filter(i=>depth(i)>=3);
// Send a fighting pair to either edge and keep a center for slower
// reinforcements. Extra wing pairs follow as the formation grows.
const wings=course(i=>{
  const flank=offset(i)===middle;
  if(flank&&(depth(i)===0||depth(i)===2))return depth(i);
  return flank?8+depth(i)*3:3+depth(i)*2+offset(i);
});
const shieldwall=course(i=>depth(i)*FILES+offset(i));

function sunwall(troops){
  const guards=troops.filter(t=>front(t.card));
  const wards=troops.filter(t=>['ranged','magic','support','siege'].includes(t.card.role));
  const result=new Map(),occupied=new Set();
  function place(t,cell){result.set(t.slot,cell);occupied.add(cell);}
  const width=Math.min(guards.length,FILES);
  for(let j=0;j<width;j++)place(guards[j],lanes[j]*RANKS+RANKS-1);
  const behind=[7,5,3,1,8,6,4,2,0];
  for(let j=0;j<Math.min(wards.length,width*(RANKS-1));j++)
    place(wards[j],lanes[j%width]*RANKS+behind[Math.floor(j/width)]);
  const remaining=shieldwall.filter(i=>!occupied.has(i));
  let next=0;
  for(const t of troops)if(!result.has(t.slot))place(t,remaining[next++]);
  return result;
}

function footprint(faction,troops){
  const count=troops.length;
  if(faction==='horde'){
    // A third troop on the same flank gets the bonus. Splitting the pack
    // leaves it alone until the opposite wing also has a partner.
    if(count<4)return Array.from({length:count},(_,i)=>RANKS-1-i);
    return wings.slice(0,count).sort(forward);
  }
  if(faction==='storm'){
    // Reserve the second line even when a small force could fit abreast.
    const melee=troops.filter(t=>line(t.card)<2).length;
    const front=screen.slice(0,melee),taken=new Set(front);
    const rear=firingLine.filter(i=>!taken.has(i));
    return front.concat(rear,screen.filter(i=>!taken.has(i)&&depth(i)<3)).slice(0,count).sort(forward);
  }
  const layout={undead:host,grove:crescent,oath:diamond}[faction];
  return layout.slice(0,count).sort(forward);
}

function line(card){
  if(front(card))return 0;
  if(card.range<4)return 1;
  if(card.role==='support'||card.hero)return 3;
  return card.role==='siege'?4:2;
}
export function factionPlan(leader){
  const {slots,faction}=leader;
  const troops=[];
  slots.forEach((p,slot)=>{if(p)troops.push({slot,card:CARDS[p.id]});});
  troops.sort((a,b)=>line(a.card)-line(b.card)||a.slot-b.slot);
  let plan;
  if(faction==='alliance')plan=sunwall(troops);
  else{
    const chosen=footprint(faction,troops);
    plan=new Map(troops.map((t,i)=>[t.slot,chosen[i]]));
  }
  return slots.map((p,i)=>p?{...p,point:centerOf(plan.get(i))}:p);
}
