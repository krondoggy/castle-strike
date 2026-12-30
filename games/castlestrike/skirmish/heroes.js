import { heroBearer } from './hero-roster.js';
import { CARDS } from './armies.js';
import { veteranStats } from './veterans.js';
import { battleCue } from './battle-cues.js';
import { hasUltimate,heroLevel,training } from './lane-training.js';

// The hero's own sorties advance the form, independently of global wave
// level, paid promotions and the Academy. Old deployments remain unchanged.
export const FORMS=['','Champion','Ascendant','Legendary'];
export const nextHeroStage=l=>Math.min(3,1+(l.heroMarches||0));
const cap=(name,text,mod)=>({name,text,mod});
const path=(name,stats,...leaves)=>({name,...stats,leaves});
const hero=(title,name,text,...paths)=>({title,name,text,paths});
export const HEROES={
  aurelia:hero('Keeper of Noon','Sunfall','Strike the target for 150 piercing damage and 3 nearby foes for 65 each.',
    path('Zenith',{power:9},
      cap('High Sun','Deal 90 more damage to the primary target.',{damage:90}),
      cap('Brand','Burn all targets for 10/s for 3s.',{burn:10})),
    path('Far Horizon',{reach:1.5},
      cap('Solar Fan','Hit 2 more foes within 7m.',{targets:2,radius:2}),
      cap('Sundial','Root each target for 1.4s.',{root:1.4}))),
  cassian:hero('Hammer of the Gate','Anvil Break','Smash 4 ground foes within 5m for 82 physical damage each and strip 4 armor for 6s.',
    path('Siegebreaker',{power:9},
      cap('Blacksmith','Strip 7 armor instead.',{strip:7}),
      cap('Overhand','Deal 35 more damage per target.',{damage:35})),
    path('Iron Oath',{armor:2},
      cap('Earthshock','Stun each foe for 0.8s.',{stun:.8}),
      cap('Goldplate','Gain a 180 HP shield for 5s.',{shield:180}))),
  varka:hero('Keeper of Embers','Pyre Dance','Ignite 4 enemies near the target for 14/s for 5s and rally 3 allies for 3s.',
    path('Kilnheart',{health:10},
      cap('Wild Chant','Rally lasts 6s.',{rally:6}),
      cap('Ash Cloak','Shield each rallied ally for 50 HP for 5s.',{shield:50})),
    path('Firebrand',{power:9},
      cap('White Heat','Burn for 21/s instead.',{burn:21}),
      cap('Firestorm','Ignite 2 more enemies within 7m.',{targets:2,radius:2}))),
  drogan:hero('The Last Rampart','Shield March','Shield yourself for 220 HP for 5s and bash 3 ground foes within 5m for 45 damage. Slow them by 40% for 4s.',
    path('Iron Hide',{health:10},
      cap('Furnace Heart','Gain 150 more shield.',{shield:150}),
      cap('Stand Together','Shield 2 nearby allies for 75 HP for 5s.',{friends:2})),
    path('Battering Ram',{power:9},
      cap('Ram Head','Bashes deal 45 more damage.',{damage:45}),
      cap('Crushing Weight','Stun each foe for 1s.',{stun:1}))),
  nyxara:hero('The Winter Widow','White Silence','Freeze 4 foes near the target for 1.2s and deal 55 magic damage to each. Slowed foes take 40 more.',
    path('Rime Weaver',{reach:1.5},
      cap('Glacial Tomb','Freeze for 1.9s instead.',{stun:1.9}),
      cap('Cold Front','Freeze 2 more foes within 7m.',{targets:2,radius:2})),
    path('Shard Witch',{haste:9},
      cap('Ice Lance','Deal 32 more damage per target.',{damage:32}),
      cap('Winter Hunger','Heal for 42 HP per target.',{leech:42}))),
  vargul:hero('The Crimson Hunger','Blood Hunt','Strike the weakest nearby ground foe for 190 physical damage, plus 100 below half health. Heal yourself for 130 HP.',
    path('Ravager',{haste:9},
      cap('Open Vein','Deal 100 more damage.',{damage:100}),
      cap('Hamstring','Stun the victim for 1.8s.',{stun:1.8})),
    path('Red Pact',{health:10},
      cap('Feast','Heal yourself for 275 HP instead.',{heal:275}),
      cap('Blood Kin','Also heal 3 nearby allies for 55 HP.',{friends:3}))),
  faelan:hero('The Elder Stag','Forest Bastion','Bind 4 ground foes within 6m for 2s. Shield 3 allies for 85 HP for 5s.',
    path('Ironwood',{armor:2},
      cap('Ancient Bark','Shields absorb 55 more.',{shield:55}),
      cap('Shelter','Shield 2 more allies.',{friends:2})),
    path('Thorn Crown',{power:9},
      cap('Bark Spikes','Deal 36 magic damage to each bound target.',{damage:36}),
      cap('Entangle','Bind 2 more enemies within 8m for 2.5s.',{targets:2,radius:2,root:2.5}))),
  linnet:hero('The Green Arrow','Nightshade Rain','Drench 5 foes near the target with poison for 14/s for 5s. Slow them by 40% for 5s.',
    path('Deadly Bloom',{haste:9},
      cap('Hemlock','Poison deals 20/s instead.',{burn:20}),
      cap('Thorn Tip','Also deal 28 piercing damage on impact.',{damage:28})),
    path('Snare Master',{reach:1.5},
      cap('Heavy Nettles','Slow by 65% instead.',{slow:.65}),
      cap('Windborne','Drench 2 more foes within 7m.',{targets:2,radius:2}))),
  astrid:hero('The Sky Hunter','Thunder Run','Lightning strikes the 4 strongest attackers near your target for 125, 100, 75 and 50 magic damage.',
    path('High Voltage',{power:9},
      cap('Forked Sky','Deal 32 more damage per bolt.',{damage:32}),
      cap('Static Grip','Stun each victim for 0.7s.',{stun:.7})),
    path('Storm Rider',{haste:9},
      cap('Tailwind','Rally yourself for 5s and gain a 90 HP ward for 5s.',{rally:5}),
      cap('Downburst','Slow each victim by 55% for 4s.',{slow:.55}))),
  orrin:hero('The Stone Keeper','Rune Circle','Cleanse armor breaks and shield 4 allies for 75 HP for 5s. Allies already shielded heal for 100 HP instead.',
    path('Deep Stone',{armor:2},
      cap('Seal of Granite','Shields absorb 40 more. Healing restores 40 more.',{bonus:40}),
      cap('Great Circle','Protect 2 more allies.',{friends:2})),
    path('Thunder Rune',{power:9},
      cap('Battle Carving','Also rally recipients for 3s.',{rally:3}),
      cap('Rune Shock','Strike 3 nearby foes for 55 magic damage.',{damage:55}))),
  sera:hero('Blade of the Oath','Final Challenge','Strike a nearby enemy hero or the closest ground foe for 235 physical damage. Curse the foe for 6s and rally yourself for 5s.',
    path('Judgment',{power:9},
      cap('Final Word','Deal 100 more damage.',{damage:100}),
      cap('Disarm','Stun the target for 2s.',{stun:2})),
    path('Penance',{haste:9},
      cap('Sanctified Steel','Shield yourself for 175 HP for 5s.',{shield:175}),
      cap('Mercy','Heal your 2 weakest nearby allies for 85 HP.',{friends:2}))),
  cael:hero('The Dawn Seer','Second Sunrise','Cleanse the weakest ally within 11m of poison, slow, armor breaks and curses. Restore 200 HP and ward them for 150 HP for 5s.',
    path('Prophecy',{reach:1.5},
      cap('Fresh Start','Restore 145 more HP.',{heal:145}),
      cap('Hallowed Ground','The ward absorbs 140 more.',{shield:140})),
    path('Divine Will',{health:10},
      cap('Destiny','Rally the ally for 6s.',{rally:6}),
      cap('Retribution','Smite the target for 150 magic damage.',{damage:150}))),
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
  bryn:hero('Captain of the First Light','Banner of Dawn','Rally 4 allies within 9m for 4s and shield each for 65 HP for 5s.',
    path('Standard Bearer',{health:10},
      cap('Golden Cloth','Grant 35 more shield per ally.',{shield:35}),
      cap('Field Hospital','Also heal each ally for 40 HP.',{heal:40})),
    path('Spear Marshal',{power:9},
      cap('Forced March','Rally for 7s instead.',{rally:7}),
      cap('Muster Call','Reach 2 more allies within 12m.',{friends:2,radius:3}))),
  lucan:hero('The Amber Shepherd','Solar Communion','Smite the target for 140 magic damage and heal 3 allies within 10m for 70 HP each.',
    path('Daystar',{power:9},
      cap('Burning Crook','Smite for 105 more damage.',{damage:105}),
      cap('Blinding Light','Stun the target for 1.8s.',{stun:1.8})),
    path('Lightbringer',{reach:1.5},
      cap('Amber Chalice','Heal 45 more HP per ally.',{heal:45}),
      cap('Pilgrim’s Rest','Also ward each ally for 45 HP for 5s.',{shield:45}))),
  razka:hero('The Twin Crescents','Twin Moons','Throw two axes for 150 piercing damage each at the weakest foes near the target. Deal 60 extra below half health.',
    path('Blood Tracker',{haste:9},
      cap('Deep Cut','Each axe deals 55 more damage.',{damage:55}),
      cap('Pinned Prey','Each axe roots for 1.6s.',{root:1.6})),
    path('Moon Chaser',{reach:1.5},
      cap('Red Orbit','Burn each victim for 15/s for 4s.',{burn:15}),
      cap('Hunting Feast','Heal for 70 HP per axe.',{leech:70}))),
  mogran:hero('Heart of the Mountain','Caldera','Erupt beneath 4 ground foes within 6m for 55 magic damage and burn for 10/s for 4s.',
    path('Lava Core',{power:9},
      cap('Lava Bomb','Deal 35 more damage per foe.',{damage:35}),
      cap('White Lava','Burn for 19/s instead.',{burn:19})),
    path('Basalt King',{armor:2},
      cap('Cooling Crust','Slow each foe by 45% for 4s.',{slow:.45}),
      cap('Crater Rim','Gain a 180 HP shield for 5s.',{shield:180}))),
  vesper:hero('Voice of the Veil','Choir of Dread','Curse 5 foes near the target for 6s, reducing damage by 22%. Deal 55 magic damage to each, or 85 if already cursed.',
    path('Night Singer',{reach:1.5},
      cap('Echo Chamber','Reach 2 more foes within 8m.',{targets:2,radius:2}),
      cap('Discord','Strip 4 armor from each foe for 5s.',{strip:4})),
    path('Last Lament',{haste:9},
      cap('Shrill Cry','Deal 28 more damage per foe.',{damage:28}),
      cap('Stolen Breath','Heal for 32 HP per foe.',{leech:32}))),
  ossian:hero('Lord of the Barrow','Grave Splitter','Cleave 4 ground foes within 5m for 75 physical damage. Gain a 35 HP shield per foe for 5s.',
    path('Barrow Warden',{health:10},
      cap('Bone Plate','Gain 35 more shield per foe.',{shield:35}),
      cap('Bone Prison','Root each victim for 1.5s.',{root:1.5})),
    path('Ossuary King',{power:9},
      cap('Heavy Blade','Deal 35 more damage per foe.',{damage:35}),
      cap('Grave Robber','Heal for 36 HP per foe.',{leech:36}))),
  mira:hero('Lady of Petals','Bloom Tide','Cleanse slows and heal 4 allies within 10m for 75 HP each. Those below half health gain 45 more HP.',
    path('Flower Crown',{health:10},
      cap('Honeycomb','Heal 35 more HP per ally.',{heal:35}),
      cap('Silk Petals','Grant each ally a 40 HP shield for 5s.',{shield:40})),
    path('Wild Breeze',{haste:9},
      cap('Meadow Wind','Reach 2 more allies within 13m.',{friends:2,radius:3}),
      cap('Spring Revel','Rally each ally for 3s.',{rally:3}))),
  rowth:hero('Claw of the Elder Oak','Bearquake','Stun 4 ground foes within 5m for 1s, deal 55 physical damage to each and heal yourself for 125 HP.',
    path('Bark Mantle',{armor:2},
      cap('Winter Rest','Restore 145 more HP.',{heal:145}),
      cap('Thick Hide','Gain a 165 HP shield for 5s.',{shield:165})),
    path('Great Bear',{power:9},
      cap('Earth Ripper','Deal 35 more damage per foe.',{damage:35}),
      cap('Deep Tremor','Stun for 1.7s instead.',{stun:1.7}))),
  skadi:hero('The Northern Star','Winter Spear','Pierce up to 4 foes in a 16m line for 90 damage each and root them for 1.3s.',
    path('Glacier Runner',{haste:9},
      cap('Ice Floe','Root for 2.3s instead.',{root:2.3}),
      cap('Polar Veil','Shield yourself for 160 HP for 5s.',{shield:160})),
    path('Spear of Frost',{power:9},
      cap('Black Ice','Deal 35 more damage per foe.',{damage:35}),
      cap('Splintered Mail','Strip 5 armor from each foe for 5s.',{strip:5}))),
  fenrik:hero('Fang of the Tempest','Thunder Hunt','Strike the target for 210 magic damage. Heal yourself for 100 HP and rally for 5s.',
    path('Lightning Fang',{haste:9},
      cap('Storm Bite','Deal 110 more damage.',{damage:110}),
      cap('Thunderclap','Stun the target for 1.7s.',{stun:1.7})),
    path('Pack Leader',{health:10},
      cap('Second Wind','Heal yourself for 140 more HP.',{heal:140}),
      cap('Wolf Call','Also rally 3 nearby allies for 5s.',{friends:3}))),
  ilyra:hero('The Veiled Eye','Total Eclipse','Deal 65 magic damage to 4 foes near the target. Strip 4 armor and slow by 35% for 5s.',
    path('Dark Moon',{reach:1.5},
      cap('Deep Shadow','Strip 7 armor instead.',{strip:7}),
      cap('Long Night','Reach 2 more foes within 7m.',{targets:2,radius:2})),
    path('Blood Moon',{power:9},
      cap('Scarlet Halo','Deal 35 more damage per foe.',{damage:35}),
      cap('Falling Stars','Stun each foe for 0.9s.',{stun:.9}))),
  garron:hero('Keeper of the Reliquary','Judgment Bell','Bash 3 ground foes within 5m for 65 physical damage and stun for 0.7s. Ward 3 allies for 65 HP for 5s.',
    path('Chapel Guard',{armor:2},
      cap('Holy Seal','Grant 45 more shield per ally.',{shield:45}),
      cap('Sanctuary Bell','Ward 2 more allies.',{friends:2})),
    path('Chain Master',{power:9},
      cap('Iron Chime','Deal 45 more damage per foe.',{damage:45}),
      cap('Ringing Ears','Stun for 1.5s instead.',{stun:1.5}))),
};
const choice=n=>n===1||n===2;
export const validTalents=t=>Array.isArray(t)&&t.length===2&&choice(t[0])&&choice(t[1]);
export function validHeroLeader(l,allowed){
  if(l.heroTalents===undefined&&l.heroMarches===undefined)return true;
  return allowed&&(l.keep===3||!!l.heroChoice)&&(l.heroTalents===undefined||validTalents(l.heroTalents))&&
    (l.heroMarches===undefined||Number.isInteger(l.heroMarches)&&l.heroMarches>=1&&l.heroMarches<=3&&l.sent>0);
}
export function validHeroUnit(u,l,m={}){
  if(training(m)&&u.hero&&!u.summonedBy&&u.hp>0&&
    (!u.heroStage||u.level!==heroLevel(l)||(u.build?.[2]||0)!==(l.build?.[2]||0)))return false;
  if(u.heroStage===undefined)return u.heroTalents===undefined&&u.ultimateUsed===undefined;
  return !!HEROES[u.unitId]&&u.hero&&!u.summonedBy&&Number.isInteger(u.heroStage)&&u.heroStage>=1&&u.heroStage<=(l.heroMarches||0)&&
    (u.heroTalents===undefined||u.heroStage>=2&&validTalents(u.heroTalents)&&u.heroTalents.every((n,i)=>n===l.heroTalents?.[i]))&&
    (u.ultimateUsed===undefined||hasUltimate(m,u)&&u.ultimateUsed===true&&u.attacks>=(u.build?.[4]===1?2:3));
}
export const heroPath=(id,t)=>HEROES[id]?.paths[t?.[0]-1];
export const capstone=(id,t)=>heroPath(id,t)?.leaves[t[1]-1];
export function heroStats(stats,id,stage,talents){
  return stage>=2&&talents?veteranStats(stats,heroPath(id,talents)):stats;
}
export function deployHero(u,l){
  const stage=nextHeroStage(l);
  l.heroMarches=u.heroStage=stage;
  if(stage>=2&&l.heroTalents&&!u.heroTalents){
    u.heroTalents=l.heroTalents.slice();
    const {maxHp,damage,armor,range,attackSpeed}=heroStats(u,u.unitId,stage,u.heroTalents);
    Object.assign(u,{maxHp,damage,armor,range,attackSpeed});
  }
}
export function planHero(l,cmd){
  const {id,branch,capstone}=cmd,leader=l;
  l=heroBearer(leader,id)||leader;
  if(typeof id!=='string'||!CARDS[id]?.hero||!(l.heroChoice===id||leader.keep===3&&leader.slots.some(p=>p?.id===id)))return {ok:false,message:'Choose your hero first.'};
  if(l.heroTalents)return {ok:false,message:'Your hero already has a path.'};
  if(!choice(branch)||!choice(capstone))return {ok:false,message:'Choose a talent and its legendary upgrade.'};
  l.heroTalents=[branch,capstone];
  return {ok:true,message:CARDS[id].name+' · '+heroPath(id,l.heroTalents).name};
}

// Only troop targets count, so powers cannot be farmed on a lone castle.
// Resolve through the engine's normal mitigation, cleanse and scoring rules.
export function castUltimate(s,u,target,tools){
  if(!hasUltimate(s.muster,u)||u.ultimateUsed||u.attacks<(u.build?.[4]===1?2:3)||!target||target.kind||target.hp<=0||
    tools.distance(u,target)>u.range+2)return false;
  const m=capstone(u.unitId,u.heroTalents)?.mod||{};
  const {nearby,abilityHits,heal,ward,applyStatus}=tools;
  // Separate the stronger legendary burn or armor break from later
  // regular attacks, which refresh only their own status instance.
  const source={id:u.id+'-ultimate',team:u.team,unitId:u.unitId};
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
    case 'bryn':
      for(const t of friendly(9+(m.radius||0),4+(m.friends||0))){
        bless(t,m.heal,65+(m.shield||0));
        t.rallyTime=Math.max(t.rallyTime,m.rally||4);
      }
      break;
    case 'lucan':
      hit(target,140+(m.damage||0),'magic',m.stun);
      for(const t of friendly(10,3))bless(t,70+(m.heal||0),m.shield);
      break;
    case 'razka':{
      const foes=enemy(target,6,Infinity).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id));
      for(const t of [foes[0]||target,foes[1]||target]){
        hit(t,(t.hp<t.maxHp/2?210:150)+(m.damage||0),'piercing');
        if(m.root)tools.applyControl(t,'root',m.root,u);
        if(m.burn)applyStatus(t,'poisons',m.burn,4,source);
        if(m.leech)heal(u,m.leech,u);
      }
      break;
    }
    case 'mogran':
      for(const t of enemy(u,6,4)){
        hit(t,55+(m.damage||0));
        applyStatus(t,'poisons',m.burn||10,4,source);
        if(m.slow)applyStatus(t,'slows',m.slow,4,source);
      }
      if(m.shield)bless(u,0,m.shield);
      break;
    case 'vesper':
      for(const t of enemy(target,6,5)){
        hit(t,(t.curseTime?85:55)+(m.damage||0));
        t.curseTime=Math.max(t.curseTime||0,6);
        if(m.strip)applyStatus(t,'armorBreaks',m.strip,5,source);
        if(m.leech)heal(u,m.leech,u);
      }
      break;
    case 'ossian':{
      const foes=enemy(u,5,4);
      for(const t of foes){
        hit(t,75+(m.damage||0),'normal');
        if(m.root)tools.applyControl(t,'root',m.root,u);
      }
      if(foes.length)bless(u,foes.length*(m.leech||0),foes.length*(35+(m.shield||0)));
      break;
    }
    case 'mira':
      for(const t of friendly(10+(m.radius||0),4+(m.friends||0))){
        tools.cleanse(t,'slows');
        bless(t,(t.hp<t.maxHp/2?120:75)+(m.heal||0),m.shield);
      }
      break;
    case 'rowth':
      for(const t of enemy(u,5,4))hit(t,55+(m.damage||0),'normal',m.stun||1);
      bless(u,125+(m.heal||0),m.shield);
      break;
    case 'skadi':{
      const dx=target.x-u.x,dz=target.z-u.z,length=Math.hypot(dx,dz);
      const line=enemy(u,16,Infinity).filter(t=>{
        const x=t.x-u.x,z=t.z-u.z;
        return t!==target&&x*dx+z*dz>0&&Math.abs(x*dz-z*dx)<=1.6*length;
      });
      for(const t of [target,...line.slice(0,3)]){
        hit(t,90+(m.damage||0),'piercing');
        tools.applyControl(t,'root',m.root||1.3,u);
        if(m.strip)applyStatus(t,'armorBreaks',m.strip,5,source);
      }
      if(m.shield)bless(u,0,m.shield);
      break;
    }
    case 'fenrik':
      hit(target,210+(m.damage||0),'magic',m.stun);
      bless(u,100+(m.heal||0));
      u.rallyTime=Math.max(u.rallyTime,5);
      if(m.friends)for(const t of friendly(8,m.friends+1).filter(t=>t!==u).slice(0,m.friends)){
        t.rallyTime=Math.max(t.rallyTime,5);
        touched.add(t);
      }
      break;
    case 'ilyra':
      for(const t of enemy(target,5,4)){
        hit(t,65+(m.damage||0),'magic',m.stun);
        applyStatus(t,'armorBreaks',m.strip||4,5,source);
        applyStatus(t,'slows',.35,5,source);
      }
      break;
    case 'garron':
      for(const t of enemy(u,5,3))hit(t,65+(m.damage||0),'normal',m.stun||.7);
      for(const t of friendly(8,3+(m.friends||0)))bless(t,0,65+(m.shield||0));
      break;
    case 'aurelia':
      for(const t of enemy(target,5,4)){
        hit(t,t===target?150+(m.damage||0):65,'piercing');
        if(m.burn)applyStatus(t,'poisons',m.burn,3,source);
        if(m.root)tools.applyControl(t,'root',m.root,u);
      }
      break;
    case 'cassian':
      for(const t of enemy(u,5,4)){
        hit(t,82+(m.damage||0),'normal',m.stun);
        applyStatus(t,'armorBreaks',m.strip||4,6,source);
      }
      if(m.shield)bless(u,0,m.shield);
      break;
    case 'varka':
      for(const t of enemy(target,5,4)){
        applyStatus(t,'poisons',m.burn||14,5,source);
        touched.add(t);
      }
      for(const t of friendly(9,3)){
        bless(t,0,m.shield);
        t.rallyTime=Math.max(t.rallyTime,m.rally||3);
      }
      break;
    case 'drogan':
      bless(u,0,220+(m.shield||0));
      for(const t of enemy(u,5,3)){
        hit(t,45+(m.damage||0),'normal',m.stun);
        applyStatus(t,'slows',.4,4,u);
      }
      if(m.friends)for(const t of friendly(8,3).filter(t=>t!==u).slice(0,m.friends))bless(t,0,75);
      break;
    case 'nyxara':
      for(const t of enemy(target,5,4)){
        hit(t,(t.slowTime?95:55)+(m.damage||0),'magic',m.stun||1.2);
        if(m.leech)heal(u,m.leech,u);
      }
      break;
    case 'vargul':{
      const prey=nearby(u,target.team,6,false).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id))[0];
      if(!prey)break;
      hit(prey,(prey.hp<prey.maxHp/2?290:190)+(m.damage||0),'normal',m.stun);
      bless(u,m.heal||130);
      if(m.friends)for(const t of friendly(8,4).filter(t=>t!==u).slice(0,m.friends))bless(t,55);
      break;
    }
    case 'faelan':
      for(const t of enemy(u,6,4)){
        tools.applyControl(t,'root',m.root||2,u);
        if(m.damage)hit(t,m.damage);
        touched.add(t);
      }
      for(const t of friendly(8,3+(m.friends||0)))bless(t,0,85+(m.shield||0));
      break;
    case 'linnet':
      for(const t of enemy(target,5,5)){
        applyStatus(t,'poisons',m.burn||14,5,source);
        applyStatus(t,'slows',m.slow||.4,5,source);
        if(m.damage)hit(t,m.damage,'piercing');
        touched.add(t);
      }
      break;
    case 'astrid':{
      const attackers=nearby(target,target.team,6).sort((a,b)=>b.damage-a.damage||a.id.localeCompare(b.id));
      for(const [i,t] of attackers.slice(0,4).entries()){
        hit(t,125-25*i+(m.damage||0),'magic',m.stun);
        if(m.slow)applyStatus(t,'slows',m.slow,4,u);
      }
      if(m.rally)bless(u,0,90);
      break;
    }
    case 'orrin':
      for(const t of friendly(9,4+(m.friends||0))){
        tools.cleanse(t,'armorBreaks');
        if(t.shield>0)bless(t,100+(m.bonus||0));
        else bless(t,0,75+(m.bonus||0));
      }
      if(m.damage)for(const t of enemy(u,6,3))hit(t,m.damage);
      break;
    case 'sera':{
      const foes=enemy(u,6,Infinity),duel=foes.find(t=>t.hero)||foes[0];
      if(!duel)break;
      hit(duel,235+(m.damage||0),'normal',m.stun);
      duel.curseTime=Math.max(duel.curseTime||0,6);
      u.rallyTime=Math.max(u.rallyTime,5);
      bless(u,0,m.shield);
      if(m.friends)for(const t of friendly(8,m.friends))bless(t,85);
      break;
    }
    case 'cael':
      for(const t of friendly(11,1)){
        for(const field of ['poisons','slows','armorBreaks'])tools.cleanse(t,field);
        t.curseTime=0;
        bless(t,200+(m.heal||0),150+(m.shield||0));
      }
      if(m.damage)hit(target,m.damage);
      break;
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
