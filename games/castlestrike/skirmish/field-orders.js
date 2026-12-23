import { factionPlan, FORMATIONS } from './formations.js';
import { pointOf, setPoint, validPoint, fits, CAPACITY } from './board.js';

// Only a named order travels across the network. Apply it in place so the
// service record, branch, slot IDs and any fighters in the lane are untouched.
export function validLayout(l){
  const previous=l.previousLayout;
  if(previous===undefined)return true;
  if(!Array.isArray(previous)||previous.length!==CAPACITY)return false;
  const plan=[];
  for(const [j,p] of l.slots.entries()){
    const q=previous[j];
    if(q!==null&&(!p||!validPoint(q,p.id)))return false;
    plan.push(p&&{id:p.id,point:q||undefined});
  }
  return plan.every((p,j)=>!p||fits(plan,pointOf(j,p),j));
}
export function formUp(l,id){
  const restore=id==='restore',prior=l.previousLayout;
  if((id!=='apply'&&!restore)||restore!==!!prior)return {ok:false,message:'That formation has already changed.'};
  if(l.slots.filter(Boolean).length<2)return {ok:false,message:'Recruit two troops to form up.'};
  const plan=restore?null:factionPlan(l);
  if(!restore)l.previousLayout=l.slots.map(p=>p?.point?{...p.point}:null);
  for(const [j,p] of l.slots.entries())if(p)setPoint(p,restore?prior[j]:pointOf(j,plan[j]));
  if(restore)delete l.previousLayout;
  return {ok:true,message:restore?'Previous positions restored':FORMATIONS[l.faction].name+' · Next march'};
}
