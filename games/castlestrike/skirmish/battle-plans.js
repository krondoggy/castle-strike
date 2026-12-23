// Orders live on recruits. A deployment keeps its order even if the next
// formation is rearranged or the recruit is dismissed.
export const TACTICS={
  standard:{name:'Standard',text:'Use this troop’s usual movement and targeting.',icon:'M4 12h15m-6-6 6 6-6 6'},
  hold:{name:'Hold the line',text:'Guard nearby ranged allies and intercept threats to them.',icon:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Zm0 4v11M8 10h8'},
  flank:{name:'Flank',text:'Approach from the outside and seek exposed backline units.',icon:'M4 20V9h6m-4-4 4 4-4 4m14 7V9h-6m4-4-4 4 4 4'},
  escort:{name:'Escort',text:'Stay close to a siege engine or support troop and protect it.',icon:'M2 7v7l4 4m16-11v7l-4 4M12 3 8 9l4 6 4-6Z'},
  aggressive:{name:'Aggressive',text:'Prioritize wounded enemies within reach of the fight.',icon:'M4 20 18 6m-5 0h5v5M6 12l6 6M3 6h5M6 3v5'},
  siege:{name:'Siege focus',text:'Prioritize exposed gates, towers and the castle when nearby.',icon:'M3 20h18M6 20V9L4 7V3h4v3h3V3h3v3h3V3h3v4l-2 2v11m-8 0v-7h4v7'},
};
export const validTactic=id=>id===undefined||typeof id==='string'&&id!=='standard'&&Object.hasOwn(TACTICS,id);
export function setTactic(l,{slot,id,group}){
  const p=l.slots[slot];
  if(!Number.isInteger(slot)||!p||typeof id!=='string'||!Object.hasOwn(TACTICS,id)||group!==undefined&&group!==1)
    return {ok:false,message:'Select an order for a troop.'};
  const troops=group?l.slots.filter(q=>q?.id===p.id):[p];
  const target=id==='standard'?undefined:id;
  if(troops.every(q=>q.tactic===target))return {ok:false,message:'That order is already set.'};
  for(const q of troops){
    if(target)q.tactic=target;else delete q.tactic;
  }
  return {ok:true,message:TACTICS[id].name+' · '+troops.length+(troops.length===1?' troop':' troops')+' next march'};
}
