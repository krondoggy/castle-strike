import { CARDS, HERO_OPTIONS, heroReady } from './armies.js';
import { heroBlock, SUMMON_TICKS } from './direct.js';
import { heroesOf, heroBearer } from './hero-roster.js';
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
  const extra=!!l.heroChoice;
  if(extra&&!s.muster.direct)return no('You already chose a hero for this battle.');
  const d=HERO_OPTIONS[l.faction].find(h=>h.id===cmd.id);
  if(!d)return no('Choose a hero from your faction.');
  if(heroBearer(l,d.id))return no(d.name+' already fights for you.');
  if(extra){
    const block=heroBlock(l);
    if(block)return no(block);
    if(l.heroReserve)return no('Make room for '+CARDS[l.heroReserve.id].name+' in your formation first.');
  }
  const p={id:d.id,rank:1};
  const fixed=s.muster.practice&&i===3;
  if(!seatHero(l,p,fixed?cmd:null)){
    if(fixed)return no('Choose a clear spot for the hero.');
    if(extra)return no('Make room for another hero in your formation first.');
    // A packed yard must never cost a player the free hero or a paid troop.
    // March just behind the formation until a legal spot opens.
    l.heroReserve=p;
  }
  const h=extra?{}:l;
  h.heroChoice=d.id;
  if(extra)(l.heroes??=[]).push(h);
  if(s.muster.direct)h.heroAt=s.muster.tick+(s.muster.practice?0:SUMMON_TICKS);
  if(training(s.muster)){
    h.heroXp=0;
    if(h.heroAt)return {ok:true,message:d.name+' arrives in 30s and marches with your next wave. Choose its first ability.'};
    return {ok:true,message:d.name+' joins at level 1. Choose its first ability.'};
  }
  return {ok:true,message:d.name+' joins your next march. Tap the hero card to choose talents.'};
}
const HERO_FIELDS=['heroChoice','heroXp','spellRanks','build','heroMarches','heroTalents','heroAt'];
const validSummons=(m,h)=>h.heroAt===undefined||m.direct&&!!h.heroChoice&&Number.isInteger(h.heroAt)&&h.heroAt>=0&&h.heroAt<=m.tick+SUMMON_TICKS;
export function validDraft(s,l,i){
  const m=s.muster,reserve=l.heroReserve;
  if(![l,...(Array.isArray(l.heroes)?l.heroes:[])].every(h=>h&&validSummons(m,h)))return false;
  if(!m.heroDraft)return l.heroChoice===undefined&&l.heroes===undefined&&reserve===undefined;
  if(l.heroes!==undefined&&(!m.direct||!l.heroChoice||!Array.isArray(l.heroes)||!l.heroes.length||l.heroes.length>=l.keep||
    !l.heroes.every(h=>h&&typeof h==='object'&&Object.keys(h).every(k=>HERO_FIELDS.includes(k)))))return false;
  const heroes=l.slots.filter(p=>p&&CARDS[p.id]?.hero);
  if(l.heroChoice===undefined)return !heroes.length&&reserve===undefined&&!l.heroTalents&&!l.heroMarches;
  if(!heroReady(s)||i%3>=m.teamSize||!heroesOf(l).every(h=>HERO_OPTIONS[l.faction].some(d=>d.id===h.heroChoice)))return false;
  const ids=new Set(heroesOf(l).map(h=>h.heroChoice)),placed=new Set(heroes.map(p=>p.id));
  if(ids.size!==heroesOf(l).length||placed.size!==heroes.length||heroes.some(p=>!ids.has(p.id)))return false;
  return reserve===undefined?placed.size===ids.size:
    !!reserve&&placed.size===ids.size-1&&!placed.has(l.heroChoice)&&reserve.id===l.heroChoice&&reserve.rank===1&&!reserve.branch&&!reserve.point;
}
