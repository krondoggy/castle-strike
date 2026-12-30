import { UNIT_MAP } from '../src/data.js';
import { LEGEND } from '../src/legends.js';
import { CORPSE } from '../src/mercenaries.js';

const move=(name,color,seconds,base,describe,cast)=>({name,color,seconds,base,describe,cast});
export const SIEGE_SPECIALS={
  colossus:move('Gatebreaker','#ffb750',9,135,
    n=>'Fire a '+n+' damage siege round. Triple damage to structures. Splash half damage on 3 nearby troops.',
    ({target,area,hit},n)=>area(4,4).forEach(t=>hit(t,t.kind?3*n:t===target?n:n/2,'siege'))),
  mammoth:move('Earthshaker','#ff6538',8,94,
    n=>'Trample up to 5 foes in a 6m cone for '+n+' damage and stun for 0.9s. The tusks also pierce structures.',
    ({cone,hit},n)=>cone(6,5).forEach(t=>hit(t,n,t.kind?'siege':'normal',.9))),
  titan:move('Gravesplitter','#cb88ff',8,85,
    n=>'Smash up to 5 foes for '+n+' siege damage. Each body devoured adds 10 damage.',
    ({u,circle,hit},n)=>circle(4.7,5).forEach(t=>hit(t,n+10*(u.devoured||0),'siege'))),
  worldtree:move('Elder forest','#91f66a',9,80,
    n=>'Regrow '+n+' HP on 5 nearby allies. Roots strike 3 foes for 55 siege damage and hold them for 1s.',
    ({area,hit,allies,mend},n)=>{
      for(const t of allies(9).filter(t=>t.hp<t.maxHp).slice(0,5))mend(t,n);
      for(const t of area(4,3))hit(t,55,'siege',1,'root');
    }),
  leviathan:move('Thunderfront','#80dcff',9,90,
    n=>'Strike up to 5 foes in a cluster for '+n+' magic damage. A direct strike on a structure deals siege damage.',
    ({area,hit},n)=>area(5,5).forEach(t=>hit(t,n,t.kind?'siege':'magic'))),
  archon:move('Mass resurrection','#ffed99',11,40,
    n=>'Raise gathered troops at '+n+'% health for 20s, then strike the target for 105 siege damage. Each life can return once.',
    ({u,target,hit,revive},n)=>{revive(u,n);hit(target,105,'siege');}),
};

// Store at most three unit IDs on the Archon. No references to dead
// fighters, hidden enemy formations or unbounded battlefield history.
export function fallen(engines,unit,healGroup){
  if(unit.summonedBy)return;
  for(const engine of engines){
    if(engine.hp<=0)continue;
    if(engine.unitId==='titan'&&!(engine.devoured>=6)&&Math.hypot(engine.x-unit.x,engine.z-unit.z)<=7){
      engine.devoured=(engine.devoured||0)+1;
      healGroup(engine,[engine],70);
    }
    if(engine.unitId==='gorger'&&Math.hypot(engine.x-unit.x,engine.z-unit.z)<=CORPSE.radius)healGroup(engine,[engine],CORPSE.heal);
    if(engine.unitId==='archon'&&engine.commander===unit.commander&&!unit.hero&&!UNIT_MAP[unit.unitId].legendary&&!UNIT_MAP[unit.unitId].camp&&
      Math.hypot(engine.x-unit.x,engine.z-unit.z)<=10&&(engine.fallen?.length||0)<3)
      (engine.fallen??=[]).push(unit.unitId);
  }
}
export function raise(spawn,source,percent,receive,cards=UNIT_MAP){
  while(source.fallen?.length){
    const id=source.fallen[0],n=source.fallen.length;
    const recruit=spawn(id,source.team,source.x,Math.max(-15,Math.min(15,source.z+(n-2)*1.5)),source.id);
    if(!recruit)break;
    source.fallen.shift();
    recruit.hp=recruit.maxHp=Math.round(cards[id].hp*percent/100);
    recruit.lifespan=20;
    recruit.returned=true;
    receive(recruit);
  }
}
const ordinaryOath=id=>typeof id==='string'&&UNIT_MAP[id]?.faction==='oath'&&!UNIT_MAP[id].legendary&&!UNIT_MAP[id].hero;
export function validLegends(s,i){
  const m=s.muster,l=m.leaders[i],id=LEGEND[l.faction].id;
  const valid=p=>p.rank===1&&!p.branch;
  for(const roster of [l.slots,l.lastMarch?.troops||[]]){
    const owned=roster.filter(p=>p?.id===id);
    if(owned.length&&(!m.frontier||l.keep!==3||owned.length>1||!valid(owned[0])))return false;
  }
  let active=false;
  for(const u of s.units)if(u.commander===i){
    if(UNIT_MAP[u.unitId]?.legendary){
      if(!m.frontier||l.keep!==3||active||!valid(u)||u.summonedBy||u.specialLevel)return false;
      active=true;
    }
    if(u.devoured!==undefined&&(u.unitId!=='titan'||!Number.isInteger(u.devoured)||u.devoured<1||u.devoured>6))return false;
    if(u.fallen!==undefined&&(u.unitId!=='archon'||!Array.isArray(u.fallen)||u.fallen.length>3||!u.fallen.every(ordinaryOath)))return false;
    if(u.returned!==undefined&&(!m.frontier||l.keep!==3||u.returned!==true||!u.summonedBy||!ordinaryOath(u.unitId)||u.lifespan!==20||!valid(u)))return false;
  }
  return true;
}
