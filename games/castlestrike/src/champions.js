// Frontier's alternate heroes use the engine's normal strike, impact and
// cooldown hooks. Their reference cost sets promotion and Academy prices.
const firstHero={alliance:'paladin',horde:'blademaster',undead:'deathknight',grove:'sylva',storm:'tor',oath:'iselle'};
const wounded=(a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id);
const closest=(from,distance)=>(a,b)=>distance(from,a)-distance(from,b)||a.id.localeCompare(b.id);

export const championRules={
  aurelia:{
    area:true,
    text:'Every second shot pierces the target and hits one troop behind it within 5m for 75% damage.',
    strike({attack,source,target,damage,type},packets,{nearby,distance}){
      if(target.kind||attack.attackNumber%2)return;
      const dx=target.x-source.x,dz=target.z-source.z,length=Math.hypot(dx,dz);
      const rear=nearby(target,target.team,5).filter(t=>{
        const x=t.x-target.x,z=t.z-target.z;
        return x*dx+z*dz>0&&Math.abs(x*dz-z*dx)<=length*1.5;
      }).sort(closest(target,distance))[0];
      if(rear)packets.push({source,target:rear,type,damage:damage*.75,splash:true});
    },
  },
  cassian:{
    text:'Break 3 armor for 4s. Blows against troops with broken armor gain 35% damage.',
    strike(p){if(p.target.armorBreak>0)p.damage*=1.35;},
    impact({target,source},dealt,{applyStatus}){applyStatus(target,'armorBreaks',3,4,source);},
  },
  varka:{
    area:true,
    text:'Burn troops for 10/s for 3s. Hitting a burning or poisoned target splashes 45% damage to two foes within 4m.',
    strike({target,source,damage},packets,{nearby,distance}){
      if(!target.poisonTime)return;
      const others=nearby(target,target.team,4).filter(t=>t!==target).sort(closest(target,distance));
      for(const t of others.slice(0,2))packets.push({source,target:t,type:'magic',damage:damage*.45,splash:true});
    },
    impact({target,source},dealt,{applyStatus}){applyStatus(target,'poisons',10,3,source);},
  },
  drogan:{
    text:'Resist 30% of ranged troop damage. Below half health, resist 30% of all damage instead.',
    guard(target,source){return target.hp<target.maxHp/2||source?.unitId&&source.range>3?.7:1;},
  },
  nyxara:{
    text:'Slow troops by 35% for 3s. Every third hit on a slowed foe freezes it for 1s.',
    strike(p){
      if(p.target.slowTime>0&&p.attack.attackNumber%3===0){p.control='stun';p.duration=1;}
    },
    impact({source,target},dealt,{applyStatus}){applyStatus(target,'slows',.35,3,source);},
  },
  vargul:{
    sustain:true,
    text:'Steal 22% of damage dealt to troops. A killing blow also grants a 100 HP ward for 5s.',
    impact({source,target},dealt,{heal,ward}){
      if(!(source.hp>0&&dealt>0))return;
      heal(source,dealt*.22,source);
      if(target.hp<=0)ward(source,source,100,5);
    },
  },
  faelan:{
    cooldown:6,rangeRing:4,area:true,
    text:'Every 6s, root up to 3 ground foes within 4m for 1.2s. Gain a 4s ward of 45 HP per root landed.',
    activate(u,target,{enemy,nearby,distance,applyControl,ward}){
      const foes=nearby(u,enemy(u.team),4,false).sort(closest(u,distance)).slice(0,3);
      if(!foes.length)return false;
      const roots=foes.filter(t=>applyControl(t,'root',1.2,u));
      if(roots.length)ward(u,u,roots.length*45,4);
      return true;
    },
  },
  linnet:{
    text:'Poison troops for 8/s for 4s. Deal 40% extra damage to targets already poisoned and slowed or rooted.',
    strike(p){
      const t=p.target;
      if(t.poisonTime&&(t.rootTime||t.slowTime))p.damage*=1.4;
    },
    impact({target,source},dealt,{applyStatus}){applyStatus(target,'poisons',8,4,source);},
  },
  astrid:{
    area:true,
    text:'Lightning jumps to the strongest attacker within 5m of each target for 42% damage, or 85% against flyers.',
    strike({source,target,damage},packets,{nearby,def,effect}){
      if(target.kind)return;
      const next=nearby(target,target.team,5).filter(t=>t!==target)
        .sort((a,b)=>b.damage-a.damage||a.id.localeCompare(b.id))[0];
      if(!next)return;
      packets.push({source,target:next,type:'magic',damage:damage*(def(next).role==='flying'?.85:.42),splash:true});
      effect('lightning',target,next,.4,undefined,{semanticKind:'chain',phase:'impact',
        sourceId:source.id,unitId:source.unitId,sourceUnitId:source.unitId,team:source.team});
    },
  },
  orrin:{
    cooldown:5,rangeRing:6,sustain:true,
    text:'Every 5s in combat, ward the weakest ally within 6m for 90 HP for 4s. Also ward yourself if protecting another.',
    activate(u,target,{nearby,distance,ward}){
      if(!target||target.kind||distance(u,target)>7)return false;
      const patient=nearby(u,u.team,6).sort(wounded)[0];
      if(!patient)return false;
      ward(u,patient,90,4);
      if(patient!==u)ward(u,u,90,4);
      return true;
    },
  },
  sera:{
    text:'Deal 35% extra damage in single combat and 20% extra against heroes. The bonuses add together.',
    strike(p,packets,{nearby,def}){
      if(p.target.kind)return;
      const isolated=!nearby(p.target,p.target.team,3).some(t=>t!==p.target);
      p.damage*=1+(isolated?.35:0)+(def(p.target).hero?.2:0);
    },
  },
  cael:{
    cooldown:5,rangeRing:10,sustain:true,
    text:'Every 5s, heal the weakest wounded ally within 10m for 85 HP. Below half health, also cleanse poison and grant a 60 HP ward for 4s.',
    activate(u,target,{nearby,healGroup,cleanse,ward}){
      const patient=nearby(u,u.team,10).filter(t=>t.hp<t.maxHp).sort(wounded)[0];
      if(!patient)return false;
      if(patient.hp<patient.maxHp/2){
        cleanse(patient,'poisons');
        ward(u,patient,60,4);
      }
      healGroup(u,[patient],85);
      return true;
    },
  },
  bryn:{
    cooldown:6,rangeRing:7,
    text:'Every 6s in melee, rally yourself and the 2 hardest hitters within 7m for 2.5s, granting 35% attack haste.',
    activate(u,target,{nearby,distance}){
      if(!target||target.kind||distance(u,target)>4)return false;
      const guard=nearby(u,u.team,7).filter(t=>t!==u).sort((a,b)=>b.damage-a.damage||a.id.localeCompare(b.id));
      for(const t of [u,...guard.slice(0,2)])t.rallyTime=Math.max(t.rallyTime,2.5);
      return true;
    },
  },
  lucan:{
    sustain:true,
    text:'Turn 50% of damage dealt to troops into healing for the weakest wounded ally within 10m.',
    impact({source},dealt,{nearby,healGroup}){
      if(!(source.hp>0&&dealt>0))return;
      const patient=nearby(source,source.team,10).filter(t=>t.hp<t.maxHp).sort(wounded)[0];
      if(patient)healGroup(source,[patient],dealt*.5);
    },
  },
  razka:{
    area:true,
    text:'Every second axe ricochets to the weakest other foe within 5m for 70% damage. Against a lone foe the axe deals 40% extra damage instead.',
    strike(p,packets,{nearby}){
      const {source,target,attack,damage,type}=p;
      if(target.kind||attack.attackNumber%2)return;
      const next=nearby(target,target.team,5).filter(t=>t!==target).sort(wounded)[0];
      if(next)packets.push({source,target:next,type,damage:damage*.7,splash:true});
      else p.damage*=1.4;
    },
  },
  mogran:{
    cooldown:5,rangeRing:4,area:true,
    text:'Every 5s, scorch up to 4 ground foes within 4m for 11/s for 4s. Burning or poisoned foes also lose 3 armor for 4s.',
    activate(u,target,{enemy,nearby,distance,applyStatus}){
      const foes=nearby(u,enemy(u.team),4,false).sort(closest(u,distance)).slice(0,4);
      for(const t of foes){
        if(t.poisonTime)applyStatus(t,'armorBreaks',3,4,u);
        applyStatus(t,'poisons',11,4,u);
      }
      return foes.length>0;
    },
  },
  vesper:{
    area:true,
    text:'Curse troops for 4s, cutting damage by 22%. Hitting a cursed foe spreads the curse for 3s to the strongest uncursed foe within 5m.',
    impact({target},dealt,{nearby}){
      if(target.curseTime>0){
        const next=nearby(target,target.team,5).filter(t=>!t.curseTime)
          .sort((a,b)=>b.damage-a.damage||a.id.localeCompare(b.id))[0];
        if(next)next.curseTime=3;
      }
      target.curseTime=Math.max(target.curseTime,4);
    },
  },
  ossian:{
    area:true,
    text:'Cleave one nearby ground foe for 50% damage. Double the cleave against summoned troops or shielded foes.',
    strike({source,target,damage,type},packets,{nearby,distance}){
      if(target.kind)return;
      const next=nearby(target,target.team,3,false).filter(t=>t!==target).sort(closest(target,distance))[0];
      if(next)packets.push({source,target:next,type,damage:next.summonedBy||next.shield?damage:damage*.5,splash:true});
    },
  },
  mira:{
    cooldown:5,rangeRing:9,sustain:true,
    text:'Every 5s, heal the 2 weakest wounded allies within 9m for 60 HP each. A lone patient receives 95 HP instead.',
    activate(u,target,{nearby,healGroup}){
      const patients=nearby(u,u.team,9).filter(t=>t.hp<t.maxHp).sort(wounded).slice(0,2);
      if(!patients.length)return false;
      healGroup(u,patients,patients.length===1?95:60);
      return true;
    },
  },
  rowth:{
    text:'Resist 25% of damage from melee troops. Claw strikes deal 35% more damage to rooted or stunned foes.',
    guard(target,source){return source?.unitId&&source.range<=3?.75:1;},
    strike(p){if(p.target.rootTime||p.target.stunTime)p.damage*=1.35;},
  },
  skadi:{
    text:'Javelins deal 40% more damage to troops at least 8m away. Closer hits slow by 45% for 3s.',
    strike(p,packets,{distance}){
      if(!p.target.kind&&distance(p.source,p.target)>=8)p.damage*=1.4;
    },
    impact({target,source},dealt,{distance,applyStatus}){
      if(distance(source,target)<8)applyStatus(target,'slows',.45,3,source);
    },
  },
  fenrik:{
    text:'Gain 5% attack damage for every 10% of missing health. Below half health, every third strike also stuns a troop for 0.7s.',
    strike(p){
      const {source,target,attack}=p;
      p.damage*=1+.5*(1-source.hp/source.maxHp);
      if(!target.kind&&source.hp<source.maxHp/2&&attack.attackNumber%3===0){p.control='stun';p.duration=.7;}
    },
  },
  ilyra:{
    text:'Deal 50% more damage to shielded troops. Unshielded enemies lose 2 armor for 4s.',
    strike(p){if(p.target.shield)p.damage*=1.5;},
    impact({source,target},dealt,{applyStatus}){
      if(!target.shield)applyStatus(target,'armorBreaks',2,4,source);
    },
  },
  garron:{
    text:'Every third strike against troops grants a 100 HP ward for 4s. While shielded, your flail deals 25% extra damage.',
    strike(p){if(p.source.shield)p.damage*=1.25;},
    impact({attack,source},dealt,{ward}){
      if(attack.attackNumber%3===0)ward(source,source,100,4);
    },
  },
};

function champion(id,faction,job,hp,damage,armor,attackSpeed,range,speed,attackType,armorType,ability,counter,targeting={}){
  const name=id[0].toUpperCase()+id.slice(1),text=championRules[id].text;
  return {id,faction,name,model:id,hero:true,role:'hero',baseHero:firstHero[faction],job,
    tier:3,cost:420,supply:6,hp,damage,armor,attackSpeed,range,speed,attackType,armorType,
    abilityId:id,ability,text,abilityDescription:text,counter,canHitAir:range>3,targeting};
}

export const CHAMPIONS=Object.fromEntries([
  champion('aurelia','alliance','Solar Archer',710,71,3,1.28,12,2.52,'piercing','medium','Sunshaft','raider'),
  champion('cassian','alliance','Ironbreaker',1080,66,7,1.42,2.2,2.42,'normal','heavy','Dent plate','mage',{antiArmor:true}),
  champion('varka','horde','Flame Shaman',690,58,3,1.5,9.5,2.52,'magic','light','Coal shower','archer',{clusterHunter:true}),
  champion('drogan','horde','Shield Lord',1190,48,8,1.32,2,2.24,'normal','heavy','Tower shield','mage'),
  champion('nyxara','undead','Frost Witch',700,61,3,1.36,10,2.55,'magic','light','Hoarfrost','nightcat'),
  champion('vargul','undead','Blood Reaver',930,66,5,1.1,2.1,2.74,'normal','heavy','Blood feast','wyvern'),
  champion('faelan','grove','Stag Guardian',1130,57,7,1.42,2.3,2.3,'normal','heavy','Root mantle','banshee'),
  champion('linnet','grove','Venom Huntress',720,57,4,1.12,11.5,2.67,'piercing','medium','Foxglove','knight'),
  champion('astrid','storm','Storm Archer',710,61,4,1.36,11,2.5,'piercing','medium','Stormwire','raider',{antiAir:true}),
  champion('orrin','storm','Rune Warden',1060,62,7,1.37,2.2,2.33,'normal','heavy','Stone pact','mage'),
  champion('sera','oath','Holy Duelist',925,57,6,1.02,2.1,2.85,'normal','medium','Trial by steel','skeleton',{heroHunter:true}),
  champion('cael','oath','Oracle',740,46,4,1.32,9,2.42,'magic','medium','Second breath','nightcat'),
  champion('bryn','alliance','Banner Captain',1020,59,7,1.36,2.8,2.48,'normal','heavy','Raise the colors','banshee'),
  champion('lucan','alliance','Sun Priest',735,52,3,1.37,9.5,2.45,'magic','light','Amber grace','raider'),
  champion('razka','horde','Axe Huntress',765,57,4,1.17,9,2.74,'piercing','medium','Returning crescent','knight'),
  champion('mogran','horde','Magma Titan',1200,68,8,1.78,2.4,2.12,'normal','heavy','Molten wake','mage'),
  champion('vesper','undead','Wailing Spirit',680,58,3,1.34,10.5,2.62,'magic','light','Chilling refrain','nightcat'),
  champion('ossian','undead','Bone Knight',1030,70,6,1.53,2.4,2.4,'normal','heavy','Marrow cleave','wyvern'),
  champion('mira','grove','Flower Fae',675,43,3,1.38,9.5,2.65,'magic','light','Sister blossoms','raider'),
  champion('rowth','grove','Barkhide Bear',1120,65,6,1.32,2.1,2.47,'normal','heavy','Bark and claw','mage'),
  champion('skadi','storm','Ice Huntress',710,68,3,1.39,12,2.62,'piercing','medium','Glacier cast','raider'),
  champion('fenrik','storm','Wolf Berserker',910,60,5,1.08,2,2.92,'normal','medium','Storm fury','gryphon'),
  champion('ilyra','oath','Eclipse Seer',725,58,3,1.31,10,2.5,'magic','light','Veiled moon','nightcat'),
  champion('garron','oath','Flail Crusader',1100,54,8,1.34,2.5,2.3,'normal','heavy','Votive chain','banshee'),
].map(d=>[d.id,d]));
