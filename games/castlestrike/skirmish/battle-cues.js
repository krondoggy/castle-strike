// Cosmetic snapshots stay outside saves and command replays. A spectator,
// headless arena or fast-forwarding match may never drain this queue.
const pending=new WeakMap();
const point=u=>({x:u.x,z:u.z,id:u.id,team:u.team,unitId:u.unitId});
export function battleCue(s,id,u,targets=[]){
  let list=pending.get(s);
  if(!list)pending.set(s,list=[]);
  if(list.length>=96){
    const expendable=list.findIndex(c=>c.id!=='ultimate');
    if(expendable===-1&&id!=='ultimate')return;
    list.splice(Math.max(0,expendable),1);
  }
  list.push({id,at:s.time,source:point(u),targets:targets.slice(0,12).map(point),
    ...(id==='ultimate'&&u.build?.[2]===2?{alternate:true}:{})});
}
export function drainBattleCues(s){
  const list=pending.get(s);
  if(list)pending.delete(s);
  return list||[];
}
