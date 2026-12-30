import { troopsOf, unlock } from './armies.js';
import { RANKS, FILES } from './board.js';
import { PEASANT_COST } from './frontier.js';
import { MINE_COSTS } from './direct.js';

// These are ordinary paid orders for a fresh custom battle. The briefing
// only previews them, so backing out cannot change a saved game.
export function openingPlan(faction,choice,direct=false){
  const orders=[];
  let gold=0;
  const hire=job=>{
    orders.push({type:'hire',job});
    gold+=PEASANT_COST;
  };
  const recruit=(role,rank)=>{
    const troop=troopsOf({faction,direct}).find(d=>d.role===role&&unlock(d)===1);
    // Cinderclan fights on the flank. Keep each pair in the same file
    // within three deployment metres for shields and nearby abilities.
    const file=faction==='horde'?0:Math.floor((FILES-1)/2);
    orders.push({type:'recruit',id:troop.id,slot:file*RANKS+rank});
    gold+=troop.cost;
    return troop;
  };
  if(choice!=='settle'&&choice!=='strike')return {orders,gold,lumber:0};
  if(direct){
    if(choice==='settle'){orders.push({type:'mine'});gold+=MINE_COSTS[0];}
  }else hire('gold');
  if(choice==='settle'&&!direct)hire('lumber');
  const guard=recruit('frontline',RANKS-2);
  const ranged=choice==='strike'?recruit('ranged',RANKS-4):null;
  return {orders,gold,lumber:0,guard,ranged};
}
