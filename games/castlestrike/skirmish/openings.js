import { TROOPS, unlock } from './armies.js';
import { RANKS, FILES } from './board.js';
import { lumberPrice, PEASANT_COST } from './frontier.js';

// These are ordinary paid orders for a fresh custom battle. The briefing
// only previews them, so backing out cannot change a saved game.
export function openingPlan(faction,choice){
  const orders=[];
  let gold=0,lumber=0;
  const hire=job=>{
    orders.push({type:'hire',job});
    gold+=PEASANT_COST;
  };
  const recruit=(role,rank)=>{
    const troop=TROOPS[faction].find(d=>d.role===role&&unlock(d)===1);
    // Cinderclan fights on the flank. Keep each pair in the same file
    // within three deployment metres for shields and nearby abilities.
    const file=faction==='horde'?0:Math.floor((FILES-1)/2);
    orders.push({type:'recruit',id:troop.id,slot:file*RANKS+rank});
    gold+=troop.cost;
    lumber+=lumberPrice(troop.id);
    return troop;
  };
  if(choice!=='settle'&&choice!=='strike')return {orders,gold,lumber};
  hire('gold');
  if(choice==='settle')hire('lumber');
  const guard=recruit('frontline',RANKS-2);
  const ranged=choice==='strike'?recruit('ranged',RANKS-4):null;
  return {orders,gold,lumber,guard,ranged};
}
