import test from 'node:test';
import assert from 'node:assert/strict';
import { AURAS, applyAuras, nearbyAuras } from '../skirmish/commander-auras.js';
import { HEROES } from '../skirmish/heroes.js';
import { CARDS } from '../skirmish/armies.js';

const unit=(unitId,team='player',extra={})=>({
  unitId,team,hero:!!CARDS[unitId]?.hero,x:0,z:0,hp:100,maxHp:100,range:CARDS[unitId]?.range,...extra,
});
const field=(...units)=>({muster:{battlePlans:true},units});
function hit(s,source,target,extra={}){
  const p={source,target,attack:{attackNumber:1},type:'normal',damage:100,...extra};
  applyAuras(s,[p]);
  return +p.damage.toFixed(6);
}
// One representative ally from each hero's own house. Each case specifies
// the exact effect on an otherwise identical 100-point packet.
const cases={
  paladin:['footman',90,{shield:5}],
  aurelia:['archer',112],
  cassian:['spearman',90],
  bryn:['knight',112,{rallyTime:1}],
  lucan:['priest',88],
  blademaster:['raider',108],
  varka:['shaman',113,{},{poisonTime:1}],
  drogan:['demolisher',90,{}, {range:9}],
  razka:['wyvern',114,{}, {hp:40}],
  mogran:['demolisher',111,{}, {kind:'gate'}],
  deathknight:['skeleton',114,{summonedBy:'necro'}],
  nyxara:['cryptfiend',114,{}, {rootTime:1}],
  vargul:['reaper',115,{hp:20}],
  vesper:['banshee',87,{}, {curseTime:2}],
  ossian:['graveengine',111],
  sylva:['druid',91,{hp:40}],
  faelan:['nightcat',90],
  linnet:['dryad',115,{}, {poisonTime:1}],
  mira:['moth',87],
  rowth:['oak',124,{}, {}, {attack:{attackNumber:3}}],
  tor:['stormseer',124,{}, {}, {type:'magic',attack:{attackNumber:3}}],
  astrid:['harpoon',115,{}, {unitId:'gryphon'}],
  orrin:['coil',87,{armorBreak:2}],
  skadi:['rain',110,{}, {x:6}],
  fenrik:['ram',111,{z:-4}],
  iselle:['abbess',88,{}, {}, {type:'magic'}],
  sera:['crusader',114,{}, {unitId:'raider'}],
  cael:['templar',86,{}, {}, {splash:true}],
  ilyra:['quarrel',114,{}, {armorBreak:2}],
  garron:['belfry',85,{}, {kind:'tower'}],
};

test('Every faction has five distinct commander auras that can support its own troops',()=>{
  const ids=Object.keys(HEROES).sort();
  assert.deepEqual(Object.keys(AURAS).sort(),ids);
  assert.deepEqual(Object.keys(cases).sort(),ids);
  assert.equal(new Set(ids.map(id=>AURAS[id].name)).size,30);
  for(const id of ids){
    const a=AURAS[id],[troop,expected,self,other,packet]=cases[id];
    assert.equal(CARDS[id].faction,CARDS[troop].faction);
    assert.ok(a.text&&a.radius>=5&&a.radius<=10);
    const friend=unit(troop,'player',self),foe=unit('footman','enemy',other);
    const hero=unit(id,'player',{x:a.radius,z:friend.z});
    const s=field(friend,foe,hero);
    const strike=()=>a.guard?hit(s,foe,friend,packet):hit(s,friend,foe,packet);
    assert.deepEqual(nearbyAuras(s,friend),[a],id);
    const before=structuredClone(s);
    assert.equal(strike(),expected,id);
    assert.deepEqual(s,before);
    hero.x+=.001;
    assert.equal(strike(),100,id);
    assert.deepEqual(nearbyAuras(s,friend),[]);
    hero.x=0;hero.hp=0;
    assert.equal(strike(),100,id);
    hero.hp=100;hero.team='enemy';
    assert.deepEqual(nearbyAuras(s,friend),[]);
    hero.team='player';delete s.muster.battlePlans;
    assert.equal(strike(),100,id);
    assert.deepEqual(nearbyAuras(s,friend),[]);
  }
});

test('Only the strongest offensive and defensive aura applies even with overlapping waves from allied commanders',()=>{
  const hero=unit('blademaster'),guard=unit('cassian','enemy');
  const source=unit('knight','player',{rallyTime:4}),target=unit('footman','enemy');
  const s=field(source,target,hero,guard,unit('bryn'),unit('paladin','enemy'),unit('blademaster'),unit('cassian','enemy'));
  assert.equal(nearbyAuras(s,target).length,2);
  assert.equal(nearbyAuras(s,source).length,2);
  assert.equal(hit(s,source,target),100.8);
  s.units.reverse();
  assert.equal(hit(s,source,target),100.8);
  assert.equal(hit(s,hero,guard),100);
  assert.equal(hit(s,unit('knight','player',{hp:0}),guard),100);
  assert.equal(hit(s,hero,unit('archer','enemy')),100);
  assert.deepEqual(nearbyAuras(s,hero),[]);
});

test('Storm Charge follows the attacking troop’s own cadence and packet type',()=>{
  const source=unit('stormseer'),target=unit('ghoul','enemy');
  const s=field(unit('tor'),source,target);
  const packets=[1,2,3,4,5,6].map(attackNumber=>({
    source,target,type:'magic',damage:50,attack:{attackNumber}
  }));
  applyAuras(s,packets);
  assert.deepEqual(packets.map(p=>p.damage),[50,50,62,50,50,62]);
  assert.equal(hit(s,source,target,{type:'magic',attack:null}),100);
  assert.equal(hit(s,source,target,{attack:{attackNumber:3}}),100);
});
