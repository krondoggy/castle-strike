// Frontier siege engines have a dedicated slot in the catalogue, but occupy
// ordinary formation space. One surviving engine stays on the road.
function legend(id,faction,name,hp,damage,armor,attackSpeed,range,speed,attackType,armorType,ability,text,counter){
  const role=id==='leviathan'?'flying':'siege';
  return {id,faction,name,model:id,legendary:true,hero:false,role,tier:3,cost:720,lumber:130,supply:6,
    hp,damage,armor,attackSpeed,range,speed,attackType,armorType,abilityId:id,ability,text,abilityDescription:text,
    counter,canHitAir:id==='leviathan'||id==='archon',job:'Legendary siege',
    targeting:{structureHunter:true,clusterHunter:role==='siege',antiAir:role==='flying'}};
}
const engines=[
  legend('colossus','alliance','Imperial Colossus',1420,205,6,2.95,16,1.96,'siege','fortified',
    'Shrapnel','Cannon shells splash 55% damage within 4.3m. Cannot target flyers.','wyvern'),
  legend('mammoth','horde','War Mammoth',2050,105,7,1.65,2.6,2.45,'normal','heavy',
    'Ivory tusks','After a 4m run the first hit deals double damage. A waiting pike can block the charge.','spearman'),
  legend('titan','undead','Grave Titan',1650,104,5,1.8,2.5,2.18,'normal','heavy',
    'Devour fallen','Consumes up to 6 fallen troops within 7m to heal for 70 HP each. Summons give no health.','mage'),
  legend('worldtree','grove','Ancient Worldtree',1490,88,4,2.1,9.5,1.85,'magic','heavy',
    'Living bark','A canopy of branches absorbs 20% of ranged attack damage.','knight'),
  legend('leviathan','storm','Tempest Leviathan',1190,98,4,1.8,10,2.5,'magic','light',
    'Cloud rider','Flies above ground forces. Each bolt jumps to a second foe within 4m for 35% damage.','archer'),
  legend('archon','oath','Celestial Archon',1240,90,5,1.85,10.5,2.05,'magic','medium',
    'Soul lantern','Gathers up to 3 fallen troops from its own commander within 10m. Heroes and summons are excluded.','raider'),
];
export const LEGENDS=Object.fromEntries(engines.map(d=>[d.id,d]));
export const LEGEND=Object.fromEntries(engines.map(d=>[d.faction,d]));
export const legendRules={
  colossus:{radius:4.3,damageRatio:.55},
  mammoth:{minDistance:4,damageMultiplier:2,stunDuration:.65},
  titan:{},
  worldtree:{guard:(_t,source)=>source?.range>3?.8:1},
  leviathan:{strike(p,packets,{nearby}){
    const other=nearby(p.target,p.target.team,4).find(t=>t!==p.target);
    if(other)packets.push({...p,target:other,damage:p.damage*.35,main:false,splash:true});
  }},
  archon:{},
};
