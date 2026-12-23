import { rageBonus } from './traditions.js';

// Per-recruit paths. Values in each pair describe the actual combat bonuses.
// The same definitions drive the choice screen, deployment and the guide.
const path=(name,traits)=>({name,...traits});
export const PATHS={
  // Sunward
  footman:[path('Royal Sentinel',{armor:4,guard:85}),path('Dawnblade',{power:10,cleave:36})],
  archer:[path('Cloudpiercer',{reach:3,air:40}),path('Flockmaster',{haste:12,cleave:26})],
  spearman:[path('Wall Captain',{health:14,armor:3}),path('Dragon Pike',{reach:1,finish:36})],
  knight:[path('Banner Knight',{armor:3,mend:92}),path('Sunbreaker',{power:14,cleave:30})],
  priest:[path('High Curate',{cooldown:18,mend:65}),path('Chapel Warden',{armor:3,guard:140})],
  mage:[path('Storm Herald',{haste:14,reach:2}),path('Astronomer',{cooldown:15,burst:115})],
  ballista:[path('Gate Cracker',{siege:40,reach:2}),path('Volley Engine',{haste:16,burst:150})],
  gryphon:[path('Sky Marshal',{health:15,guard:105}),path('Thunderbeak',{air:32,burst:125})],
  paladin:[path('Dawn Regent',{armor:3,mend:165}),path('Solar Judge',{power:12,cleave:45})],
  engineer:[path('Siege Architect',{siege:35,haste:12}),path('Saboteur',{cooldown:18,burst:96})],
  // Cinderclan
  grunt:[path('Cinderhide',{health:17,armor:2}),path('Red Maw',{haste:14,finish:32})],
  headhunter:[path('Spinehunter',{reach:2,air:38}),path('Blightdart',{haste:13,cooldown:12})],
  raider:[path('Iron Lariat',{armor:3,cooldown:16}),path('Fangrider',{reach:1,cleave:40})],
  shaman:[path('Ember Elder',{cooldown:15,guard:100}),path('Pyre Caller',{haste:17,burst:85})],
  ironmaw:[path('Slag Eater',{health:15,mend:95}),path('Anvil Splitter',{power:16,finish:30})],
  demolisher:[path('Magma Mortar',{reach:3,burst:165}),path('Wall Eater',{siege:36,haste:11})],
  tauren:[path('Mountain Chief',{armor:4,guard:122}),path('Worldshaker',{cleave:45,cooldown:14})],
  wyvern:[path('Flamewing',{haste:16,air:35}),path('Venom Queen',{cooldown:18,burst:116})],
  blademaster:[path('Blood Khan',{health:14,mend:158}),path('Cinder Reaver',{haste:13,finish:44})],
  drummer:[path('War Singer',{cooldown:15,mend:72}),path('March Keeper',{health:18,guard:120})],
  // Veilbound
  ghoul:[path('Crypt Feaster',{armor:2,haste:14}),path('Carrion King',{finish:50,reach:0.7})],
  skeleton:[path('Tomb Warden',{armor:3,health:13}),path('Bone Scythe',{haste:13,cleave:32})],
  cryptfiend:[path('Brood Matron',{health:14,guard:90}),path('Sky Trapper',{air:44,reach:2})],
  necromancer:[path('Ossuary Lord',{cooldown:18,guard:80}),path('Soul Thief',{burst:108,mend:68})],
  banshee:[path('Wailing Shade',{reach:2,cooldown:15}),path('Death Oracle',{finish:32,burst:112})],
  abomination:[path('Corpse Citadel',{health:18,armor:3}),path('Plague Butcher',{cleave:39,burst:120})],
  graveengine:[path('Sepulchre',{reach:2,siege:42}),path('Funeral Choir',{cooldown:17,burst:152})],
  frostwyrm:[path('Glacial Tyrant',{armor:3,health:15}),path('Winter Reign',{power:14,cooldown:16})],
  deathknight:[path('Grave Sovereign',{guard:180,cooldown:12}),path('Dread Cavalier',{haste:12,cleave:46})],
  reaper:[path('Pale Harvester',{mend:105,health:13}),path('Headsman',{power:12,finish:47})],
  // Briarwild
  oak:[path('Ancient Oak',{health:19,armor:2}),path('Thornwall',{reach:0.9,cleave:38})],
  dryad:[path('Orchard Keeper',{mend:80,reach:2}),path('Rose Stalker',{haste:15,finish:29})],
  nightcat:[path('Moon Prowler',{armor:3,haste:12}),path('Black Fang',{power:13,finish:42})],
  druid:[path('Springkeeper',{mend:90,cooldown:14}),path('Bark Sage',{guard:135,health:13})],
  briarhide:[path('Mossback',{armor:3,mend:115}),path('Red Claw',{cleave:41,haste:13})],
  moth:[path('Dream Weaver',{reach:2,guard:110}),path('Dusk Oracle',{burst:98,cooldown:16})],
  briarshot:[path('Siege Blossom',{siege:39,reach:2}),path('Bramble Queen',{haste:15,burst:145})],
  owl:[path('Frost Watcher',{air:40,reach:2.5}),path('Silent Talon',{haste:15,finish:39})],
  sylva:[path('Wildmother',{mend:150,armor:3}),path('Thorn Empress',{power:15,burst:175})],
  spore:[path('Spore Colony',{health:16,guard:82}),path('Rotcap',{cooldown:15,burst:94})],
  // Stormkin
  crag:[path('Granite Guard',{armor:4,health:10}),path('Faultbreaker',{power:12,cleave:35})],
  harpoon:[path('Sky Anchor',{air:45,reach:2}),path('Chain Hunter',{haste:14,burst:92})],
  ram:[path('Avalanche Rider',{armor:3,guard:107}),path('Peak Charger',{power:15,finish:30})],
  stormseer:[path('Cloud Reader',{reach:2,haste:13}),path('Lightning Sage',{cooldown:16,burst:110})],
  golem:[path('Runic Colossus',{health:17,armor:3}),path('Quarry Lord',{cleave:44,reach:0.8})],
  rune:[path('Rune Keeper',{guard:105,cooldown:14}),path('Hex Carver',{finish:34,burst:95})],
  coil:[path('Tower Lance',{siege:38,reach:2.5}),path('Arc Dynamo',{cooldown:17,haste:11})],
  roc:[path('Storm Crown',{air:38,armor:3}),path('Thunderclaw',{power:13,burst:128})],
  tor:[path('Thane of Rain',{health:15,mend:175}),path('Thane of Thunder',{haste:15,burst:186})],
  rain:[path('Mist Healer',{mend:76,cooldown:16}),path('Sheltering Sky',{armor:3,guard:140})],
  // Oathbound
  vigil:[path('Vow Keeper',{armor:3,guard:99}),path('Vigilant Blade',{cleave:34,haste:13})],
  quarrel:[path('Hawk Knight',{reach:2,air:44}),path('Judicator',{power:12,finish:35})],
  monk:[path('Iron Disciple',{health:12,armor:3}),path('Fist of Dawn',{haste:16,burst:94})],
  templar:[path('Hospitaller',{mend:113,cooldown:14}),path('Chapel Knight',{armor:3,cleave:35})],
  abbess:[path('Mother Superior',{guard:138,health:12}),path('Bell Keeper',{cooldown:14,mend:103})],
  crusader:[path('Oath Marshal',{armor:3,guard:121}),path('Sun Cavalier',{power:14,cleave:38})],
  belfry:[path('Siege Choir',{siege:42,haste:10}),path('Peal of Ruin',{reach:2,burst:160})],
  seraph:[path('Mercybringer',{mend:124,cooldown:12}),path('Winged Aegis',{guard:164,armor:2})],
  iselle:[path('Queen Protector',{armor:4,guard:170}),path('Queen of Ash',{power:16,cleave:43})],
  censor:[path('Confessor',{mend:86,reach:2}),path('Ash Judge',{burst:94,finish:36})],
};
export const veteran=(id,branch)=>branch===1||branch===2?PATHS[id]?.[branch-1]:null;
export const validPath=p=>p.branch===undefined||(p.rank===3&&!!veteran(p.unitId||p.id,p.branch));
const traits={
  health:n=>'+'+n+'% health',armor:n=>'+'+n+' armor',power:n=>'+'+n+'% attack',
  haste:n=>'+'+n+'% attack speed',reach:n=>'+'+n+'m range',
  cooldown:n=>n+'% shorter special cooldown',
  guard:n=>'Special shields the weakest nearby ally for '+n+' HP for 6s.',
  mend:n=>'Special heals the weakest nearby ally for '+n+' HP.',
  burst:n=>'Special adds '+n+' magic damage to its target.',
  siege:n=>'Basic attacks deal '+n+'% extra damage to buildings.',
  air:n=>'Basic attacks deal '+n+'% extra damage to flyers.',
  finish:n=>'Basic attacks deal '+n+'% extra damage to troops below 40% health.',
  cleave:n=>'Basic attacks cleave two nearby enemies for '+n+'% damage.',
};
export const benefits=path=>Object.keys(path).filter(k=>traits[k]).map(k=>traits[k](path[k]));
export const cooldownOf=(seconds,path)=>Math.round(seconds*(100-(path?.cooldown||0)))/100;
export function veteranStats(p,path){
  if(!path)return p;
  return {...p,maxHp:Math.round(p.maxHp*(1+(path.health||0)/100)),
    damage:Math.round(p.damage*(1+(path.power||0)/100)),armor:p.armor+(path.armor||0),
    range:p.range+(path.reach||0),attackSpeed:p.attackSpeed/(1+(path.haste||0)/100)};
}

// Resolve the primary hit once. Extra strikes cannot recursively cleave.
export function modifyHits(packets,nearby,lookup,units){
  const end=packets.length;
  for(let i=0;i<end;i++){
    const p=packets[i];
    if(!p.attack?.unitId)continue;
    const {target:t,source}=p;
    const snapshot=source.branch?null:lookup(source.id);
    if(source.tradition==='rage'||snapshot?.rage)p.damage*=1+rageBonus((p.attack.attackNumber||1)-1);
    if(!p.main)continue;
    const path=veteran(p.attack.unitId,source.branch||snapshot?.branch);
    if(!path)continue;
    if(t.kind&&path.siege)p.damage*=1+path.siege/100;
    if(units[t.unitId]?.role==='flying'&&path.air)p.damage*=1+path.air/100;
    if(!t.kind&&path.finish&&t.hp<t.maxHp*.4)p.damage*=1+path.finish/100;
    if(!path.cleave)continue;
    const victims=nearby(t,t.team,3,units[p.attack.unitId].canHitAir).filter(u=>u!==t);
    const dist=u=>Math.hypot(u.x-t.x,u.z-t.z);
    victims.sort((a,b)=>dist(a)-dist(b)||a.id.localeCompare(b.id));
    for(const target of victims.slice(0,2)){
      packets.push({target,damage:p.damage*path.cleave/100,source,type:p.type,splash:true});
    }
  }
}
