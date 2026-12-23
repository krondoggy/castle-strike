import { UNIT_MAP } from '../src/data.js';

export const BASTIONS={
  alliance:{name:'Dawn Chapel',text:'Heal the weakest defender for 75 and shield them for 80 HP for 5s.'},
  horde:{name:'Pitch Cauldron',text:'Blast up to 4 ground troops for 45 damage and burn them for 10 per second for 3s.'},
  undead:{name:'Bone Rampart',text:'Raise a Boneguard for 12s. It pursues siege first.'},
  grove:{name:'Thornheart',text:'Root up to 2 ground troops for 1.5s and restore 50 HP to the standing gate.'},
  storm:{name:'Thunder Spire',text:'Strike up to 3 foes for 55 damage each and slow them by 35% for 2s.'},
  oath:{name:'Rune Watch',text:'Summon a Vigil for 12s with a 95 HP runic shield for the first 6s.'},
};

const siege=u=>UNIT_MAP[u.unitId].role==='siege'&&u.siegeKit!=='crew';
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const weakest=(a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||byId(a,b);
const enemy=b=>b.team==='player'?'enemy':'player';

// All four posts can cover the full width of the approach. Pick distinct
// targets first, and concentrate the remaining arrows on the nearest engine.
function volley(s,gate,{id,effect}){
  const depth=u=>Math.abs(u.x-gate.x);
  const targets=s.units.filter(u=>u.hp>0&&u.team!==gate.team&&depth(u)<=(siege(u)?18:12))
    .sort((a,b)=>siege(b)-siege(a)||depth(a)-depth(b)||byId(a,b));
  if(!targets.length)return;
  const shots=Array.from({length:4},(_,i)=>targets[i%targets.length]).sort((a,b)=>a.z-b.z);
  for(const [i,target] of shots.entries()){
    const z=(i-1.5)*26/3;
    const origin={id:gate.id,kind:'gate',team:gate.team,x:gate.x,z};
    const flight=Math.max(1,Math.ceil(Math.hypot(origin.x-target.x,z-target.z)/2))/10;
    const attackId=id('attack'),impactAt=s.time+flight;
    // Use normal projectile resolution. Arrows already released stay in
    // flight after a breach and can survive a checkpoint or a duel pause.
    s.projectiles.push({
      id:attackId,sourceId:gate.id,sourceKind:'gate',targetId:target.id,team:gate.team,
      unitId:null,abilityId:null,kind:'arrow',attackType:'piercing',attackNumber:1,charge:false,
      startedAt:s.time,releaseAt:s.time,impactAt,x:origin.x,z,tx:target.x,tz:target.z,
      range:siege(target)?18:12,damage:siege(target)?38:19,
    });
    const bow={...origin,x:gate.x+(gate.team==='player'?1.85:-1.85)};
    effect('arrow',bow,target,flight,undefined,{phase:'release',semanticKind:'arrow',impactAt,attackId});
  }
}

function summon(s,tower,target,tools){
  if(s.units.some(u=>u.hp>0&&u.summonedBy===tower.id))return;
  const vigil=s.muster.leaders[tower.team==='player'?0:3].faction==='oath';
  const x=tower.x+(tower.team==='player'?5:-5);
  const guard=tools.spawn(vigil?'vigil':'skeleton',tower.team,x,tower.z*.8,tower.id);
  if(!guard)return;
  guard.lifespan=12;
  guard.targetId=target.id;
  guard.targetCommitUntil=s.time+1.5;
  if(vigil)tools.ward(tower,guard,95,6);
  tools.effect('magic',tower,guard,.7,null,{semanticKind:'revive'});
}

function cast(s,tower,tools){
  const faction=s.muster.leaders[tower.team==='player'?0:3].faction;
  const air=faction==='storm'||faction==='alliance';
  const distance=u=>tools.distance(tower,u);
  const foes=tools.nearby(tower,enemy(tower),22,air)
    .filter(u=>siege(u)||distance(u)<=16)
    .sort((a,b)=>siege(b)-siege(a)||distance(a)-distance(b)||byId(a,b));
  if(!foes.length)return;
  const target=foes[0];
  switch(faction){
    case 'alliance': {
      const ally=tools.nearby(tower,tower.team,16).sort(weakest)[0];
      if(ally){
        const amount=tools.heal(ally,75,tower);
        if(amount)tools.effect('heal',tower,ally,.65,null,{semanticKind:'heal',amount});
        tools.ward(tower,ally,80,5);
      }
      break;
    }
    case 'horde': {
      tools.effect('explosion',target,target,.65,null,{team:tower.team,sourceId:tower.id,
        unitId:null,sourceUnitId:null,sourceKind:'tower',semanticKind:'siege',phase:'impact',radius:3.5});
      for(const u of foes.filter(u=>tools.distance(target,u)<=3.5).slice(0,4)){
        tools.hurt(u,45,tower.team,'magic',tower);
        tools.applyStatus(u,'poisons',10,3,tower);
      }
      break;
    }
    case 'undead':
    case 'oath':
      summon(s,tower,target,tools);
      break;
    case 'grove': {
      for(const u of foes.slice(0,2))tools.applyControl(u,'root',1.5,tower);
      const gate=s.structures.find(b=>b.kind==='gate'&&b.team===tower.team&&b.id.endsWith('inner')===tower.id.includes('inner'));
      if(gate&&gate.hp>0&&gate.hp<gate.maxHp){
        const amount=Math.min(50,gate.maxHp-gate.hp);
        gate.hp+=amount;
        tools.effect('heal',tower,gate,.7,null,{semanticKind:'heal',amount});
      }
      break;
    }
    case 'storm': {
      let source=tower;
      for(const u of foes.slice(0,3)){
        tools.effect('lightning',source,u,.4,null,{semanticKind:'chain',phase:'impact',
          team:tower.team,sourceId:tower.id,sourceKind:'tower',unitId:null,sourceUnitId:null});
        tools.hurt(u,55,tower.team,'magic',tower);
        tools.applyStatus(u,'slows',.35,2,tower);
        source=u;
      }
      break;
    }
  }
}

// Stagger neighboring towers by four seconds and the two lines by two.
// Mirror these phases on both banks. No per-building timers or RNG to save.
export function stepBastions(s,tools){
  if(!s.muster.strongholds||!s.units.length)return;
  const tick=s.muster.tick;
  if(tick%20&&tick%15)return;
  for(const b of s.structures){
    if(b.hp<=0)continue;
    if(b.kind==='gate'&&b.archers&&tick%30===(b.id.endsWith('inner')?15:0))volley(s,b,tools);
    if(b.kind==='tower'&&b.specialized&&tick%80===(b.z>0?40:0)+(b.id.includes('inner')?20:0))cast(s,b,tools);
  }
}
