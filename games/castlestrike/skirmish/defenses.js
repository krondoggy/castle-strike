// Derive warnings from visible health. Neither online snapshots nor old
// saves need to carry an alert history. Game time freezes the cue on pause.
export function watchDefenses(){
  const last=new Map();
  return (structures,time)=>{
    const targets={};
    for(const b of structures){
      const previous=last.get(b.id);
      const hit=previous&&previous.hp>b.hp?time:previous?.hit;
      if(!previous||previous.hp!==b.hp)last.set(b.id,{hp:b.hp,hit});
      if(!(time-hit<4))continue;
      const current=targets[b.team];
      // The castle always takes priority when two positions are hit.
      if(!current||b.kind==='castle'||current.kind!=='castle'&&hit>last.get(current.id).hit){
        targets[b.team]=b;
      }
    }
    return targets;
  };
}

export function defenseLabel(target){
  if(target.kind==='castle')return 'Castle under attack';
  if(target.kind==='gate')return (target.id.endsWith('inner')?'Inner':'Outer')+' gate '+(target.hp>0?'under attack':'breached');
  if(target.z===0)return 'Tower '+(target.hp>0?'under attack':'destroyed');
  const line=target.id.includes('inner')?'Inner':'Forward';
  return line+' tower '+(target.hp>0?'under attack':'destroyed');
}
