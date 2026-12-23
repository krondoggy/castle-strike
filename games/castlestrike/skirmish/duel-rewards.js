import { WAVE, QUICK_START, waveAt } from './campaign.js';
import { ESCORTS } from './siege-workshop.js';

export const REWARD_TICKS=150;
export const REWARDS={
  banner:{name:'War Banner',text:'+8% attack damage for the next team rotation.'},
  treasury:{name:'Royal Treasury',text:'Each commander receives 50 gold and 20 lumber.'},
  reinforcements:{name:'Reinforcements',text:'Two elite guards join the push for 70 seconds.'},
  fortification:{name:'Fortification',text:'Repair up to 8% of each standing defense and 4% of the castle.'},
  arcane:{name:'Arcane Blessing',text:'Heroes in the next rotation recharge basic spells 25% sooner.'},
};
const rewardKeys=Object.keys(REWARDS);
const team=i=>i<3?'player':'enemy';
const captain=d=>d.winner==='player'?0:3;
const valid=id=>typeof id==='string'&&Object.hasOwn(REWARDS,id);
export function pendingReward(m){
  const d=m.duels?.at(-1);
  if(m.evolution&&d&&d.winner!=='draw'&&!d.reward)return d;
}
export function canRepair(s,winner){
  return s.structures.some(b=>b.team===winner&&b.hp>0&&b.hp<b.maxHp);
}
export function rotationReward(m,side,wave){
  const d=m.duels?.at(-1);
  return d?.winner===side&&wave>d.wave&&wave<=d.wave+m.teamSize?d.reward:undefined;
}
function grant(s,d,id,creditGold,updateFunds){
  const m=s.muster;
  d.reward=id;
  d.picked=m.tick;
  if(id==='treasury'){
    const i=captain(d);
    for(const l of m.leaders.slice(i,i+m.teamSize)){
      creditGold(m.leaders.indexOf(l),50);
      l.lumber=Math.min(99999,l.lumber+20);
    }
    updateFunds();
  }else if(id==='fortification'){
    for(const b of s.structures)if(b.team===d.winner&&b.hp>0)
      b.hp=Math.min(b.maxHp,b.hp+Math.round(b.maxHp*(b.kind==='castle'?.04:.08)));
  }else if(id==='reinforcements')d.remaining=2;
}
export function chooseReward(s,seat,id,creditGold,updateFunds){
  const d=pendingReward(s.muster);
  if(!d||d.winner!==team(seat)||!valid(id)||s.muster.tick>=waveAt(s.muster,d.wave)+REWARD_TICKS)
    return {ok:false,message:'No reward available.'};
  if(id==='fortification'&&!canRepair(s,d.winner))return {ok:false,message:'Your defenses are at full health.'};
  grant(s,d,id,creditGold,updateFunds);
  return {ok:true,message:REWARDS[id].name+' · Granted to your team'};
}
function botReward(s,d){
  if(s.structures.some(b=>b.team===d.winner&&b.hp>0&&b.hp<b.maxHp*.55))return 'fortification';
  const i=captain(d),l=s.muster.leaders[i];
  if(l.keep<3&&l.gold<220)return 'treasury';
  if(l.slots.filter(Boolean).length<7)return 'reinforcements';
  const choices=rewardKeys.filter(k=>k!=='fortification');
  return choices[(s.muster.seed+i+d.wave/10)%choices.length];
}
const guard={maxHp:535,damage:34,armor:5,range:1.8,attackSpeed:1.5,speed:2.6,lifespan:70};
export function rewardTick(s,spawn,creditGold,updateFunds){
  const m=s.muster,d=m.duels?.at(-1);
  if(!d||d.winner==='draw')return;
  if(!d.reward){
    const assisted=m.humans.some(i=>team(i)===d.winner);
    if(assisted&&m.tick<waveAt(m,d.wave)+REWARD_TICKS)return;
    grant(s,d,assisted?'banner':botReward(s,d),creditGold,updateFunds);
  }
  if(d.remaining&&m.tick<=d.picked+WAVE){
    const id=ESCORTS[m.leaders[captain(d)].faction];
    while(d.remaining){
      const u=spawn(id,d.winner,d.winner==='player'?-32:32,d.remaining===2?-2:2,d.winner+'-castle');
      if(!u)break;
      Object.assign(u,guard,{hp:guard.maxHp,retainer:d.wave});
      d.remaining--;
    }
  }
}
export function validRewards(s){
  const m=s.muster,active=new Map();
  for(const d of m.duels||[]){
    if(d.reward===undefined){
      if(d.picked!==undefined||d.remaining!==undefined||m.evolution&&d.winner!=='draw'&&m.tick>=waveAt(m,d.wave)+REWARD_TICKS)return false;
      continue;
    }
    if(!m.evolution||!valid(d.reward)||d.winner==='draw'||!Number.isInteger(d.picked)||
        d.picked<waveAt(m,d.wave)||d.picked>Math.min(m.tick,waveAt(m,d.wave)+REWARD_TICKS))return false;
    if(d.reward==='reinforcements'){
      if(!Number.isInteger(d.remaining)||d.remaining<0||d.remaining>2)return false;
      active.set(d.wave,2-d.remaining);
    }else if(d.remaining!==undefined)return false;
  }
  for(const u of s.units){
    if(u.retainer!==undefined){
      const d=m.duels?.find(e=>e.wave===u.retainer);
      if(!active.get(u.retainer)||u.team!==d.winner||u.commander!==captain(d)||u.prize||u.assault||u.returned||
         u.summonedBy!==u.team+'-castle'||u.unitId!==ESCORTS[m.leaders[u.commander]?.faction]||
         Object.keys(guard).some(k=>u[k]!==guard[k]))return false;
      active.set(d.wave,active.get(d.wave)-1);
    }
    if(u.boon!==undefined){
      if(!['arcane','banner'].includes(u.boon)||u.summonedBy||u.boon==='arcane'&&!u.hero)return false;
      const wave=Math.round(((s.time-u.age+.1)*10+(m.quickStart?QUICK_START:0))/WAVE);
      if(!m.duels?.some(d=>d.winner===u.team&&d.reward===u.boon&&wave>d.wave&&wave<=d.wave+m.teamSize))return false;
    }
  }
  return true;
}
