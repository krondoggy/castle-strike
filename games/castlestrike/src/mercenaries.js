// Mercenaries for hire under Direct Strike rules. Every commander can hire
// from all four camps for gold and crystals. Each kind has a limit, and they
// march with every wave like any other troop. They follow no crown, so faction
// traits, ranks and unit upgrades don't apply to them.
// Prices, limits and jobs follow that map. Health and damage are doubled like
// the other troops. Never tune a number once it is live without a new flag.
export const CAMPS={
  reavers:{name:'Road Reavers',trade:'Break wards and silence casters'},
  ogres:{name:'Stonejaw Ogres',trade:'Few, huge and hard to stop'},
  bears:{name:'Frostpaw Bears',trade:'Burst damage and staying power'},
  trolls:{name:'Mire Trolls',trade:'Strip armor and hunt heroes'},
};

const nearest=(center,radius,{nearby,distance},air)=>nearby(center,center.team,radius,air).filter(v=>v!==center)
  .sort((a,b)=>distance(a,center)-distance(b,center)||a.id.localeCompare(b.id));
const caster=d=>d?.role==='magic'||d?.role==='support';
export const DEATHMARK={radius:3.5,damage:160,health:330};
export const CORPSE={radius:6,heal:90};

// Base traits, in the same form as src/traits.js.
export const mercTraits={
  hatchet:{id:'splitter',text:'Deals double damage to warded foes.',
    strike(p){if(p.target.shield>0)p.damage*=2;}},
  filcher:{id:'lightFingers',text:'Hits end the haste and rally effects on a foe.',
    impact({target}){target.hasteTime=target.rallyTime=0;}},
  nullmage:{id:'manaBurn',text:'Deals 60% more damage to magic and support troops.',
    strike(p,packets,{def}){if(!p.target.kind&&caster(def(p.target)))p.damage*=1.6;}},
  powder:{id:'deathmark',area:true,
    text:'Explodes when it falls. Ground foes within 3.5m take 160 damage, less if they have over 330 health.',
    fall(u,{nearby,enemy},burst){
      for(const target of nearby(u,enemy(u.team),DEATHMARK.radius,false))
        burst(target,DEATHMARK.damage*Math.min(1,DEATHMARK.health/target.maxHp));
    }},
  hurler:{id:'armorCrusher',text:'Boulders deal 150% more damage to medium armor.',
    strike(p,packets,{def}){if(!p.target.kind&&def(p.target).armorType==='medium')p.damage*=2.5;}},
  brute:{id:'thickHide',area:true,text:'Takes 25% less damage. Each swing also hits ground foes within 2.5m for 40%.',
    guard:()=>.75,
    strike({source,target,damage,type},packets,tools){
      for(const v of nearest(target,2.5,tools,false))packets.push({source,target:v,damage:damage*.4,type,splash:true});
    }},
  mauler:{id:'heavyPaws',text:'Every third hit deals double damage.',
    strike(p){if(p.attack.attackNumber%3===0)p.damage*=2;}},
  totem:{id:'cleansingTotem',cooldown:8,rangeRing:9,sustain:true,
    text:'Every 8s in battle, frees the 3 nearest afflicted allies within 9m from poison, slows and curses.',
    activate(u,target,{nearby,distance,cleanse,effect}){
      if(!target||distance(u,target)>18)return false;
      const allies=nearby(u,u.team,9).filter(v=>v.poisonTime>0||v.slowTime>0||v.curseTime>0||v.armorBreak>0)
        .sort((a,b)=>distance(a,u)-distance(b,u)||a.id.localeCompare(b.id)).slice(0,3);
      if(!allies.length)return false;
      for(const v of allies){
        for(const key of ['poisons','slows','armorBreaks'])cleanse(v,key);
        v.curseTime=0;
      }
      effect('magic',u,u,.9,undefined,{semanticKind:'heal',radius:9});
      return true;
    }},
  gorger:{id:'corpseEater',text:'Recovers 90 HP whenever a troop falls within 6m. Summons give nothing.'},
  flayer:{id:'shadowBlade',text:'Each hit cuts 3 armor for 4s.',
    impact({source,target},dealt,{applyStatus}){applyStatus(target,'armorBreaks',3,4,source);}},
  hexer:{id:'unweave',text:'Each hit tears 45 HP off a ward first.',
    strike({target}){if(target.shield>0)target.shield=Math.max(0,target.shield-45);}},
  slayer:{id:'godSlayer',text:'Deals 80% more damage to heroes.',
    strike(p){if(p.target.hero)p.damage*=1.8;}},
};
export const mercRules=Object.fromEntries(Object.values(mercTraits).map(t=>[t.id,t]));

const merc=(id,camp,name,role,tier,cost,crystals,limit,hp,damage,armor,attackSpeed,range,speed,attackType,armorType,ability,rig)=>{
  const {id:abilityId,text}=mercTraits[id];
  return {id,camp,faction:'free',name,role,tier,cost,crystals,limit,hp,damage,armor,attackSpeed,range,speed,attackType,armorType,
    abilityId,ability,text,abilityDescription:text,rig,model:id,hero:false,supply:tier+1,
    canHitAir:['hurler','filcher','nullmage','hexer'].includes(id),
    targeting:{flanker:false,antiArmor:false,antiAir:false,healer:false,heroHunter:id==='slayer',clusterHunter:false,structureHunter:false}};
};
const list=[
  merc('hatchet','reavers','Hatchet man','ranged',1,140,210,12,520,31,1,.95,5,2.5,'normal','medium','Shield splitter','headhunter'),
  merc('filcher','reavers','Spell thief','magic',2,170,250,8,340,28,2,1.26,10,2.3,'magic','unarmored','Light fingers','necromancer'),
  merc('nullmage','reavers','Nullmage','magic',3,220,400,6,450,52,3,1.29,10,2.2,'chaos','unarmored','Mana burn','mage'),
  merc('powder','ogres','Powder ogre','frontline',1,200,300,5,900,29,0,1.35,1.9,2.2,'normal','heavy','Deathmark','ironmaw'),
  merc('hurler','ogres','Boulder hurler','ranged',2,160,320,4,600,58,0,1.55,9,2,'siege','medium','Armor crusher','headhunter'),
  merc('brute','ogres','Ogre chief','frontline',3,450,900,2,1900,125,0,1.3,2.2,2.2,'chaos','heavy','Thick hide','tauren'),
  merc('mauler','bears','Bear mauler','frontline',1,150,230,6,510,45,3,1.8,1.9,2.6,'normal','medium','Heavy paws','ironmaw'),
  merc('totem','bears','Totem keeper','support',2,220,250,6,380,40,4,1.35,10,2.1,'magic','heavy','Cleansing totem','shaman'),
  merc('gorger','bears','Bone gorger','frontline',3,285,490,6,1020,86,4,1.15,2,2.3,'chaos','heavy','Corpse eater','abomination'),
  merc('flayer','trolls','Skin flayer','frontline',1,140,200,10,520,34,3,.93,1.8,2.6,'normal','heavy','Shadow blade','grunt'),
  merc('hexer','trolls','Mire hexer','support',2,150,250,8,350,29,1,1.6,10,2.2,'magic','unarmored','Unweave','necromancer'),
  merc('slayer','trolls','Kingslayer','ranged',3,240,400,6,750,68,3,1.03,9.5,2.4,'chaos','heavy','God slayer','headhunter'),
];
export const MERCS=Object.fromEntries(list.map((d,index)=>[d.id,{...d,index}]));

// One second ability each, in the same form as skirmish/specials.js.
const skill=(name,color,seconds,base,describe,cast)=>({name,color,seconds,base,describe,cast});
export const MERC_SPECIALS={
  hatchet:skill('Axe fan','#ffb27a',8,46,
    n=>'Throw axes at 3 foes in front for '+n+' damage each.',
    ({cone,hit},n)=>cone(6,3).forEach(t=>hit(t,n,'normal'))),
  filcher:skill('Spellsteal','#7fe6d8',9,34,
    n=>'Strip the wards from 3 foes and deal '+n+' damage each. The 2 weakest allies gain a 70 HP ward for 5s if a ward was stolen.',
    ({area,hit,allies,shield},n)=>{
      let stolen=false;
      area(5,3).forEach(t=>{if(t.shield>0){t.shield=0;stolen=true;}hit(t,n);});
      if(stolen)allies(10).slice(0,2).forEach(t=>shield(t,70,5));
    }),
  nullmage:skill('Nullify','#b7a4ff',9,62,
    n=>'Hit 2 foes for '+n+' damage. Delay non-hero specials by 4s, up to 12s remaining.',
    ({area,hit,time,fieldV2},n)=>area(4,2).forEach(t=>{
      hit(t,n);
      if(t.kind||t.hero)return;
      // Readiness is an absolute timestamp. Delay a ready spell from now,
      // and keep stacked delays inside the save format's 12-second limit.
      const ready=t.specialReady||0;
      t.specialReady=fieldV2?Math.min(time+12,Math.max(time,ready)+4):ready+4;
      t.castAt=0;
    })),
  powder:skill('Shoulder charge','#ff9b4d',9,48,
    n=>'Ram the target for '+n+' damage and stun it for 0.8s.',
    ({target,hit},n)=>hit(target,n,'normal',.8)),
  hurler:skill('Rockfall','#e3b184',10,58,
    n=>'Drop rocks on 3 foes for '+n+' siege damage each.',
    ({area,hit},n)=>area(4,3).forEach(t=>hit(t,n,'siege'))),
  brute:skill('Shockwave','#ffd08a',10,180,
    n=>'Send a wave through up to 6 ground foes in a line for '+n+' damage each.',
    ({line,hit},n)=>line(9,1.7,6).forEach(t=>hit(t,n,'normal'))),
  mauler:skill('Enrage','#ff7466',9,150,
    n=>'Tear into the target for '+n+' damage, then attack 35% faster for 3s.',
    ({u,target,hit,rally},n)=>{hit(target,n,'normal');rally(u,3);}),
  totem:skill('Abolish magic','#9fe7ff',9,40,
    n=>'Break the wards of 3 foes and deal '+n+' damage each. Summoned foes take 300.',
    ({area,hit},n)=>area(5,3).forEach(t=>{if(t.shield>0)t.shield=0;hit(t,t.summonedBy?300:n);})),
  gorger:skill('Bone crush','#d8e0c0',9,110,
    n=>'Crush the target for '+n+' damage and heal for the same amount.',
    ({u,target,hit,mend},n)=>{hit(target,n,'normal');mend(u,n);}),
  flayer:skill('Flay','#c7d65c',8,44,
    n=>'Cut the target for '+n+' damage and strip 6 armor for 5s.',
    ({target,hit,status},n)=>{hit(target,n,'normal');status(target,'armorBreaks',6,5);}),
  hexer:skill('Dispel magic','#86f0b8',9,32,
    n=>'Free 3 allies from harmful effects. Hit 3 foes for '+n+' damage, or 300 if summoned.',
    ({area,allies,cleanse,hit},n)=>{
      allies(10).slice(0,3).forEach(cleanse);
      area(5,3).forEach(t=>hit(t,t.summonedBy?300:n));
    }),
  slayer:skill('Heartseeker','#ff8fb0',9,90,
    n=>'Hurl a spear for '+n+' damage, doubled against heroes.',
    ({target,hit},n)=>hit(target,target.hero?2*n:n,'normal')),
};
