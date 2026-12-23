import { CARDS } from './armies.js';
import { veteranStats } from './veterans.js';
import { battleCue } from './battle-cues.js';

// The hero's own sorties advance the form, independently of global wave
// level, paid promotions and the Academy. Old deployments remain unchanged.
export const FORMS=['','Champion','Ascendant','Legendary'];
export const nextHeroStage=l=>Math.min(3,1+(l.heroMarches||0));
const cap=(name,text,mod)=>({name,text,mod});
const path=(name,stats,...leaves)=>({name,...stats,leaves});
const hero=(title,name,text,...paths)=>({title,name,text,paths});
export const HEROES={
  paladin:hero('The Sun King','Dawn Aegis','Shield 4 allies within 8m for 85 HP each for 5s.',
    path('Lionheart',{armor:2},
      cap('Citadel','Shields absorb 35 more.',{shield:35}),
      cap('Kingsguard','Protect 2 more allies.',{targets:2})),
    path('Sunblade',{power:9},
      cap('First Light','Also heal each ally for 35.',{heal:35}),
      cap('Coronation','Rally recipients for 2.5s.',{rally:2.5}))),
  blademaster:hero('The Ash Tyrant','Cinder Wheel','Slash 4 foes within 5m for 72 physical damage and burn for 8/s for 3s.',
    path('War Furnace',{health:10},
      cap('Blood Price','Heal 28 HP per foe struck.',{leech:28}),
      cap('Slag','Strip 3 armor for 4s.',{strip:3})),
    path('Quicksteel',{haste:9},
      cap('Wildfire','Burn for 18/s instead.',{burn:18}),
      cap('Dust Devil','Hit 2 more foes within 6m.',{targets:2,radius:1}))),
  deathknight:hero('The Hollow Crown','Reaping Hour','Drain 4 foes within 6m for 60 magic damage. Recover 32 HP per foe.',
    path('Pale Rider',{power:9},
      cap('Soul Rend','Deal 30 more damage per foe.',{damage:30}),
      cap('Grave Chill','Slow foes by 45% for 4s.',{slow:.45})),
    path('Gravekeeper',{health:10},
      cap('Undying','Recover 32 more HP per foe.',{leech:32}),
      cap('Funeral Rite','Heal 3 nearby allies for 50.',{heal:50}))),
  sylva:hero('Heart of the Wild','Thornwake','Root 4 foes near the target for 1.5s. Heal 3 allies within 10m for 75 HP.',
    path('Briar Queen',{reach:1.5},
      cap('Bramble Lash','Roots deal 36 magic damage.',{damage:36}),
      cap('Deep Thicket','Root 2 more foes for 2s.',{targets:2,root:2})),
    path('Springtide',{haste:9},
      cap('Orchard','Heal 2 more allies.',{friends:2}),
      cap('Regrowth','Heal 45 more HP per ally.',{heal:45}))),
  tor:hero('Lord of Thunder','Skyfall','Strike 5 foes within 7m for 70 magic damage and stun for 0.6s.',
    path('Thunderhead',{power:9},
      cap('Overload','Deal 26 more damage per foe.',{damage:26}),
      cap('Tempest','Strike 2 more foes within 9m.',{targets:2,radius:2})),
    path('Iron Peak',{armor:2},
      cap('Aftershock','Stun for 1.2s instead.',{stun:1.2}),
      cap('Stormguard','Gain a 155 HP shield for 6s.',{shield:155}))),
  iselle:hero('The Seraph Queen','Choir of Mercy','Cleanse poison, slows and armor breaks on 5 allies within 9m. Heal each for 65 HP.',
    path('High Matron',{health:10},
      cap('Benediction','Heal 30 more HP per ally.',{heal:30}),
      cap('Vigil','Shield each ally for 30 HP for 5s.',{shield:30})),
    path('Dawn Marshal',{haste:9},
      cap('Holy March','Rally recipients for 2.5s.',{rally:2.5}),
      cap('High Choir','Reach 2 more allies within 12m.',{targets:2,radius:3}))),
};
const choice=n=>n===1||n===2;
export const validTalents=t=>Array.isArray(t)&&t.length===2&&choice(t[0])&&choice(t[1]);
export function validHeroLeader(l,allowed){
  if(l.heroTalents===undefined&&l.heroMarches===undefined)return true;
  return allowed&&l.keep===3&&(l.heroTalents===undefined||validTalents(l.heroTalents))&&
    (l.heroMarches===undefined||Number.isInteger(l.heroMarches)&&l.heroMarches>=1&&l.heroMarches<=3&&l.sent>=l.heroMarches);
}
export function validHeroUnit(u,l){
  if(u.heroStage===undefined)return u.heroTalents===undefined&&u.ultimateUsed===undefined;
  return !!HEROES[u.unitId]&&u.hero&&!u.summonedBy&&Number.isInteger(u.heroStage)&&u.heroStage>=1&&u.heroStage<=(l.heroMarches||0)&&
    (u.heroTalents===undefined||u.heroStage>=2&&validTalents(u.heroTalents)&&u.heroTalents.every((n,i)=>n===l.heroTalents?.[i]))&&
    (u.ultimateUsed===undefined||u.heroStage===3&&u.ultimateUsed===true&&u.attacks>=3);
}
export const heroPath=(id,t)=>HEROES[id]?.paths[t?.[0]-1];
export const capstone=(id,t)=>heroPath(id,t)?.leaves[t[1]-1];
export function heroStats(stats,id,stage,talents){
  return stage>=2&&talents?veteranStats(stats,heroPath(id,talents)):stats;
}
export function deployHero(u,l){
  const stage=nextHeroStage(l);
  l.heroMarches=u.heroStage=stage;
  if(stage>=2&&l.heroTalents){
    u.heroTalents=l.heroTalents.slice();
    const {maxHp,damage,armor,range,attackSpeed}=heroStats(u,u.unitId,stage,u.heroTalents);
    Object.assign(u,{maxHp,damage,armor,range,attackSpeed});
  }
}
export function planHero(l,cmd){
  const {id,branch,capstone}=cmd;
  if(l.keep!==3||typeof id!=='string'||!CARDS[id]?.hero||!l.slots.some(p=>p?.id===id))return {ok:false,message:'Recruit your hero first.'};
  if(l.heroTalents)return {ok:false,message:'Your hero already has a path.'};
  if(!choice(branch)||!choice(capstone))return {ok:false,message:'Choose a talent and its legendary upgrade.'};
  l.heroTalents=[branch,capstone];
  return {ok:true,message:CARDS[id].name+' · '+heroPath(id,l.heroTalents).name};
}

// Only troop targets count, so powers cannot be farmed on a lone castle.
// Resolve through the engine's normal mitigation, cleanse and scoring rules.
export function castUltimate(s,u,target,tools){
  if(u.heroStage!==3||u.ultimateUsed||u.attacks<3||!target||target.kind||target.hp<=0||
    tools.distance(u,target)>u.range+2)return false;
  const m=capstone(u.unitId,u.heroTalents)?.mod||{};
  const {nearby,abilityHits,heal,ward,applyStatus}=tools;
  const touched=new Set();
  const enemy=(origin,r,n)=>nearby(origin,target.team,r+(m.radius||0),CARDS[u.unitId].canHitAir)
    .sort((a,b)=>tools.distance(origin,a)-tools.distance(origin,b)||a.id.localeCompare(b.id)).slice(0,n+(m.targets||0));
  const friendly=(r,n)=>nearby(u,u.team,r).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id)).slice(0,n);
  function hit(t,damage,type='magic',duration=0){
    abilityHits.push({target:t,source:u,type,damage,...(duration?{duration,control:'stun'}:{})});
    touched.add(t);
  }
  function bless(t,hp,shield){
    if(hp)heal(t,hp,u);
    if(shield)ward(u,t,shield,5);
    if(m.rally)t.rallyTime=Math.max(t.rallyTime,m.rally);
    touched.add(t);
  }
  switch(u.unitId){
    case 'paladin':
      for(const t of friendly(8,4+(m.targets||0)))bless(t,m.heal,85+(m.shield||0));
      break;
    case 'blademaster':
      for(const t of enemy(u,5,4)){
        hit(t,72,'normal');
        applyStatus(t,'poisons',m.burn||8,3,u);
        if(m.strip)applyStatus(t,'armorBreaks',m.strip,4,u);
        if(m.leech)heal(u,m.leech,u);
      }
      break;
    case 'deathknight':
      for(const t of enemy(u,6,4)){
        hit(t,60+(m.damage||0));
        if(m.slow)applyStatus(t,'slows',m.slow,4,u);
        heal(u,32+(m.leech||0),u);
      }
      if(m.heal)for(const t of friendly(8,4).filter(t=>t!==u).slice(0,3))bless(t,m.heal);
      break;
    case 'sylva':
      for(const t of enemy(target,5,4)){
        tools.applyControl(t,'root',m.root||1.5,u);
        if(m.damage)hit(t,m.damage);
        touched.add(t);
      }
      for(const t of friendly(10,3+(m.friends||0)))bless(t,75+(m.heal||0));
      break;
    case 'tor':
      for(const t of enemy(u,7,5))hit(t,70+(m.damage||0),'magic',m.stun||.6);
      if(m.shield)ward(u,u,m.shield,6);
      break;
    case 'iselle':
      for(const t of friendly(9+(m.radius||0),5+(m.targets||0))){
        for(const field of ['poisons','slows','armorBreaks'])tools.cleanse(t,field);
        bless(t,65+(m.heal||0),m.shield);
      }
      break;
  }
  if(!touched.size)return false;
  u.ultimateUsed=true;
  battleCue(s,'ultimate',u,[...touched]);
  return true;
}
