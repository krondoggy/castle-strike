// Marches one kind of troop against another for the same gold and returns the
// share of gold left alive: 1 when `a` wins untouched, -1 when `b` does.
import {teams} from '../skirmish/lineup.js';
import {DIRECT_CARDS,FACTION,TROOPS} from '../skirmish/armies.js';

export const TROOP_IDS=FACTION.flatMap(f=>TROOPS[f].filter(d=>!d.hero).map(d=>d.id));
export function fight(a,b,gold=1200,seed=1){
  const g=teams({frontier:true,direct:true,teamSize:1,humans:[0,3],seed,
    faction:DIRECT_CARDS[a].faction,opponentFaction:DIRECT_CARDS[b].faction}),s=g.state;
  const field=(seat,id)=>{
    const l=s.muster.leaders[seat],{cost}=DIRECT_CARDS[id];
    l.keep=3;l.gold=1e5;if(!seat)s.gold=1e5;
    const count=Math.max(1,Math.min(15,Math.round(gold/cost)));
    for(let slot=0;slot<count;slot++){
      const r=g.command({type:'recruit',id,slot},seat);
      if(!r.ok)throw Error(id+': '+r.message);
    }
    return count*cost;
  };
  const spent=[field(0,a),field(3,b)];
  g.update(31);
  // Only the first march fights.
  for(const l of s.muster.leaders)l.slots=l.slots.map(()=>null);
  const sides=['player','enemy'].map(team=>s.units.filter(u=>u.team===team));
  const left=units=>units.reduce((n,u)=>n+Math.max(0,u.hp)/u.maxHp,0)/units.length;
  for(let t=0;t<95&&sides.every(units=>left(units)>.01);t++)g.update(1);
  return Math.max(-1,Math.min(1,(left(sides[0])*spent[0]-left(sides[1])*spent[1])/gold));
}
