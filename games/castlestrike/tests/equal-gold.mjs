// Standard field trials: two budgets, mirrored sides, no reinforcements.
// Round together so rounding one roster up and the other down cannot decide
// a matchup by itself. A 90g unit can field its full share of a large army.
import {teams,firstWave} from '../skirmish/lineup.js';
import {FIELD_CARDS,FACTION,TROOPS} from '../skirmish/armies.js';
import {CAPACITY,RANKS} from '../skirmish/board.js';

export const TROOP_IDS=FACTION.flatMap(f=>TROOPS[f].filter(d=>!d.hero).map(d=>d.id));
export function budgets(a,b,gold){
  // The same sizes must be used when the teams change sides.
  if(a>b)return budgets(b,a,gold).reverse();
  const ca=FIELD_CARDS[a].cost,cb=FIELD_CARDS[b].cost;
  const options=c=>{
    const n=Math.max(1,Math.round(gold/c));
    return [n-1,n,n+1].filter(k=>k>0&&k<=CAPACITY&&(k===n||Math.abs(k*c-gold)<=.18*gold));
  };
  let best=Infinity,pair;
  for(const m of options(ca))for(const n of options(cb)){
    const score=Math.abs(m*ca-n*cb)+.22*(Math.abs(m*ca-gold)+Math.abs(n*cb-gold));
    if(score<best){best=score;pair=[m,n];}
  }
  return pair;
}
// Six files, center out, filling the front before the rear. Avoid accidental
// pack bonuses on an outside file. Retain the actual movement and abilities.
const files=[4,5,3,6,2,7];
export const trialSlot=i=>files[i%files.length]*RANKS+RANKS-1-Math.floor(i/files.length);
export function fight(a,b,gold=1200,seed=1){
  const g=teams({frontier:true,direct:true,teamSize:1,humans:[0,3],seed,
    faction:FIELD_CARDS[a].faction,opponentFaction:FIELD_CARDS[b].faction}),s=g.state;
  const counts=budgets(a,b,gold);
  const field=(seat,id,count)=>{
    const l=s.muster.leaders[seat];
    l.keep=3;l.gold=1e5;if(!seat)s.gold=1e5;
    if(count>files.length*RANKS)throw Error('Budget exceeds test formation');
    for(let i=0;i<count;i++){
      const r=g.command({type:'recruit',id,slot:trialSlot(i)},seat);
      if(!r.ok)throw Error(id+': '+r.message);
    }
  };
  field(0,a,counts[0]);field(3,b,counts[1]);
  g.update(firstWave(s.muster));
  for(const l of s.muster.leaders)l.slots.fill(null);
  const sides=['player','enemy'].map(team=>s.units.filter(u=>u.team===team));
  if(sides.some((units,i)=>units.length!==counts[i]))throw Error('Incomplete trial deployment');
  const left=units=>units.reduce((n,u)=>n+Math.max(0,u.hp)/u.maxHp,0)/units.length;
  // End the field trial on elimination or before the defenders join in.
  // This keeps a tower from getting credit as an anti-air counter.
  for(let t=0;t<70&&sides.every(units=>left(units)>0);t++){
    g.update(1);
    if(s.structures.some(b=>b.nextAttackAt>0||b.hp<b.maxHp))break;
  }
  return left(sides[0])-left(sides[1]);
}
