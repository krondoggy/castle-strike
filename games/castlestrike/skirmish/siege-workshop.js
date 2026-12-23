import { UNIT_MAP } from '../src/data.js';

// One recruit can be refitted between marches. Keep the paid slot, rank,
// faction training and service record. A deployed machine never changes.
export const KITS={
  ram:{name:'Battering ram',short:'Ram',range:2.2,hp:2.15,power:.65,period:.58,armor:5,
    text:'Armored gate breaker. Deals double gate damage at close range.'},
  trebuchet:{name:'Trebuchet',short:'Treb',range:22,hp:.75,power:1.32,period:1.38,armor:0,
    text:'Lobs heavy stones from 22 m away. Slow to reload and vulnerable to flanking.'},
  tower:{name:'Siege tower',short:'Tower',range:2.45,hp:2.5,power:.55,period:.72,armor:4,
    text:'Rolls up to a wall. After a breach, sends two infantry behind the tower line for 18s. Once per march.'},
  crew:{name:'Field engineers',short:'Crew',range:8,hp:.94,power:.28,period:.45,armor:1,
    text:'Repairs a nearby engine for 85 HP every 3s and boosts its attack speed for 2s. Weak against gates.'},
};
export const canRefit=id=>UNIT_MAP[id]?.role==='siege'&&!UNIT_MAP[id].legendary;
export const validKit=(id,kit)=>kit===undefined||canRefit(id)&&typeof kit==='string'&&Object.hasOwn(KITS,kit);
export function refit(unit,key){
  const kit=key==='standard'?undefined:key;
  if(!canRefit(unit.id)||!validKit(unit.id,kit)||!key)return {ok:false,message:'Choose siege equipment.'};
  if(unit.siegeKit===kit)return {ok:false,message:'Already equipped.'};
  if(kit)unit.siegeKit=kit;else delete unit.siegeKit;
  return {ok:true,message:(KITS[kit]?.name||'Standard artillery')+' · Next march'};
}
export function fittedProfile(stats,key,training=0){
  const kit=KITS[key];
  if(!kit)return stats;
  return {...stats,range:kit.range,maxHp:Math.round(stats.maxHp*kit.hp),
    damage:Math.round(stats.damage*kit.power*(key==='ram'||key==='tower'?1+.08*training:1)),armor:stats.armor+kit.armor,
    attackSpeed:stats.attackSpeed*kit.period};
}

export const ESCORTS={alliance:'footman',horde:'grunt',undead:'skeleton',grove:'oak',storm:'golem',oath:'templar'};
export function validEquipment(s,u){
  if(!validKit(u.unitId,u.siegeKit)||u.siegeKit&&(!s.muster.strongholds||u.summonedBy))return false;
  if(u.repairAt!==undefined&&!(u.siegeKit==='crew'&&Number.isFinite(u.repairAt)&&u.repairAt>=0&&u.repairAt<=s.time))return false;
  if(u.unloaded!==undefined&&!(u.siegeKit==='tower'&&u.unloaded===true))return false;
  if(u.assault!==undefined)return s.muster.strongholds&&u.assault===true&&!!u.summonedBy&&u.lifespan===18&&
    u.unitId===ESCORTS[s.muster.leaders[u.commander]?.faction]&&!u.returned;
  if(!u.summonedBy)return true;
  // Castle reinforcements are checked against the event and its paid-out roster in validObjectives.
  if(u.prize!==undefined||u.retainer!==undefined)return u.summonedBy===u.team+'-castle';
  const tower=s.structures.find(b=>b.id===u.summonedBy);
  if(tower){
    const faction=s.muster.leaders[u.commander]?.faction;
    return tower.kind==='tower'&&tower.specialized&&tower.team===u.team&&u.commander%3===0&&
      u.lifespan===12&&!u.returned&&((faction==='undead'&&u.unitId==='skeleton')||(faction==='oath'&&u.unitId==='vigil'));
  }
  return u.unitId==='skeleton'||u.returned===true;
}

export function workSiege(s,u,tools){
  if(u.siegeKit==='crew'&&(u.repairAt===undefined||s.time-u.repairAt>=2.999)&&s.muster.tick%5===0){
    let best;
    for(const t of tools.nearby(u,u.team,9)){
      if(t.siegeKit==='crew'||UNIT_MAP[t.unitId].role!=='siege'||t.maxHp-t.hp<1)continue;
      if(!best||t.hp*best.maxHp<best.hp*t.maxHp)best=t;
    }
    if(!best)return;
    const amount=tools.heal(best,85+15*u.specialLevel,u);
    best.hasteTime=Math.max(best.hasteTime,2);
    tools.effect('heal',u,best,.65,undefined,{semanticKind:'heal',amount});
    u.repairAt=s.time;
  }
  if(u.siegeKit!=='tower'||u.unloaded)return;
  const dir=u.team==='player'?1:-1;
  for(const gate of s.structures){
    if(gate.team===u.team||gate.kind!=='gate'||gate.hp>0||Math.abs(gate.x-u.x)>4)continue;
    for(const offset of [-1,1]){
      const id=ESCORTS[UNIT_MAP[u.unitId].faction];
      const guard=tools.spawn(id,u.team,gate.x+dir*5,Math.max(-11,Math.min(11,u.z))+offset,u.id);
      if(!guard)break;
      u.unloaded=guard.assault=true;
      guard.lifespan=18;
      tools.effect('rally',u,guard,.55,undefined,{semanticKind:'rally'});
    }
    break;
  }
}
