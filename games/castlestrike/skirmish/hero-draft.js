import { CARDS, HERO_OPTIONS, heroReady } from './armies.js';
import { training } from './lane-training.js';
import { fits, pointOf, isSlot, setPoint, RANKS, FILES } from './board.js';

// An exact position is useful in practice. In a live game a single click
// places the hero near the middle of the line, ready to move like any troop.
export function seatHero(l,unit,spot){
  const put=(slot,point)=>{
    if(!isSlot(slot)||l.slots[slot]||!fits(l.slots,point??pointOf(slot),-1,unit.id))return false;
    setPoint(unit,point);
    l.slots[slot]=unit;
    delete l.previousLayout;
    delete l.heroReserve;
    return true;
  };
  if(spot)return put(spot.slot,spot.point);
  if(!l.slots.includes(null))return false;
  const near=CARDS[unit.id].range>4?3:8;
  const order=(n,center)=>Array.from({length:n},(_,i)=>i).sort((a,b)=>Math.abs(a-center)-Math.abs(b-center));
  const rows=order(FILES,(FILES-1)/2);
  for(const col of order(RANKS,near))for(const row of rows){
    const j=row*RANKS+col;
    if(l.slots[j]?put(l.slots.indexOf(null),pointOf(j)):put(j))return true;
  }
  return false;
}
export function draftHero(s,i,cmd){
  const l=s.muster.leaders[i];
  const no=message=>({ok:false,message});
  if(!heroReady(s))return no(s.muster.direct?'Heroes cannot be hired in this battle.':'Choose a free hero when wave 5 marches.');
  if(l.heroChoice)return no('You already chose a hero for this battle.');
  const d=HERO_OPTIONS[l.faction].find(h=>h.id===cmd.id);
  if(!d)return no('Choose a hero from your faction.');
  const p={id:d.id,rank:1};
  const fixed=s.muster.practice&&i===3;
  if(!seatHero(l,p,fixed?cmd:null)){
    if(fixed)return no('Choose a clear spot for the hero.');
    // A packed yard must never cost a player the free hero or a paid troop.
    // March just behind the formation until a legal spot opens.
    l.heroReserve=p;
  }
  l.heroChoice=d.id;
  if(training(s.muster)){
    l.heroXp=0;
    return {ok:true,message:d.name+' joins at level 1. Choose its first ability.'};
  }
  return {ok:true,message:d.name+' joins your next march. Tap the hero card to choose talents.'};
}
export function validDraft(s,l,i){
  const m=s.muster,reserve=l.heroReserve;
  if(!m.heroDraft)return l.heroChoice===undefined&&reserve===undefined;
  const heroes=l.slots.filter(p=>p&&CARDS[p.id]?.hero);
  if(l.heroChoice===undefined)return !heroes.length&&reserve===undefined&&!l.heroTalents&&!l.heroMarches;
  if(!heroReady(s)||i%3>=m.teamSize||!HERO_OPTIONS[l.faction].some(d=>d.id===l.heroChoice))return false;
  return reserve===undefined?heroes.length===1&&heroes[0].id===l.heroChoice:
    !!reserve&&!heroes.length&&reserve.id===l.heroChoice&&reserve.rank===1&&!reserve.branch&&!reserve.point;
}
