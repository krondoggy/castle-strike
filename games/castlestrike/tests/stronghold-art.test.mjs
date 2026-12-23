import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCastle, showDamage } from '../src/castle-model.js';
import { makeGate, moveGate } from '../src/gate-model.js';
import { dressFort } from '../src/fort-detail.js';
import { BattleMotion } from '../src/render-motion.js';
import { Aftermath } from '../skirmish/aftermath.js';
import { Contacts } from '../skirmish/contacts.js';
import { Scars } from '../skirmish/scars.js';
import { roadWear, wearKey, WALL_WEAR_LIMIT, WEAR_LIMIT } from '../skirmish/road-wear.js';

test('Shared tier additions survive the keep fall and reset on rematch',()=>{
  const b={kind:'castle',team:'player',tier:1};
  const a=makeCastle(b.team),copy=makeCastle(b.team);
  showDamage(a,0,0,true);
  dressFort(a,b,'alliance',0);
  assert.equal(a.userData.detail,undefined);
  b.tier=2;
  dressFort(a,b,'alliance',0);
  const level2=a.userData.detail.geometry;
  dressFort(copy,b,'alliance',0);
  assert.equal(copy.userData.detail.geometry,level2);
  b.tier=3;
  dressFort(a,b,'alliance',0);
  const level3=a.userData.detail.geometry;
  assert.ok(level3.attributes.position.count>level2.attributes.position.count);
  assert.equal(dressFort(a,b,'alliance',0),false);
  showDamage(a,3,1,true);
  dressFort(a,b,'alliance',3);
  assert.equal(a.userData.fall.shell.children[0].geometry,level3);
  assert.equal(a.userData.detail.parent,null);
  showDamage(a,0,0,false);
  dressFort(a,{...b,tier:1},'alliance',0);
  assert.equal(a.userData.fall,undefined);
  assert.equal(a.userData.detail.parent,null);
  assert.equal(copy.userData.detail.geometry,level2);
});

test('Six tower specializations have distinct silhouettes and retain their base rune on damage',()=>{
  const b={kind:'tower',team:'enemy',tier:3,specialized:true};
  const tower=makeCastle(b.team,true),shapes=new Set();
  for(const faction of ['alliance','horde','undead','grove','storm','oath']){
    dressFort(tower,b,faction,0);
    const {position}=tower.userData.detail.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    shapes.add(position.array.join(','));
    dressFort(tower,b,faction,2);
    const damaged=tower.userData.detail.geometry;
    assert.ok(damaged.attributes.position.count<position.count);
    dressFort(tower,{...b,specialized:false},faction,2);
    assert.ok(tower.userData.detail.geometry.attributes.position.count<damaged.attributes.position.count);
  }
  assert.equal(shapes.size,6);
});

test('Gate plating and archers upgrade independently and an instant breach still tips the panels',()=>{
  const b={kind:'gate',team:'player',tier:2,reinforced:true};
  const gate=makeGate(b.team,'storm',0),panels=gate.children[1],plain=panels.geometry;
  moveGate(gate,'storm',0,.24,0,true,true);
  dressFort(gate,b,'storm',0);
  const plated=gate.userData.detail.geometry;
  assert.notEqual(panels.geometry,plain);
  dressFort(gate,{...b,archers:true},'storm',0);
  assert.ok(gate.userData.detail.geometry.attributes.position.count>plated.attributes.position.count);
  for(const t of [1,1.22])moveGate(gate,'storm',3,1,t,true,true);
  assert.equal(gate.userData.open,.24);
  assert.ok(panels.visible&&panels.position.y<0);
  moveGate(gate,'storm',3,1,1.6,true,true);
  assert.ok(!panels.visible);
  moveGate(gate,'storm',0,0,0,false);
  assert.equal(panels.geometry,plain);
});

test('Construction on a paused tick updates the counterbattery and gate without changing door motion',()=>{
  const b={id:'wall',kind:'gate',team:'enemy',open:.5,hp:800,maxHp:1000,tier:1};
  const t={id:'post',kind:'tower',team:b.team,tier:1,battery:false,hp:500,maxHp:600};
  const state={version:3,status:'playing',time:4,paused:true,structures:[b,t]};
  const motion=new BattleMotion();
  const before=motion.sample(state,[]).structures;
  Object.assign(b,{tier:3,hp:1150,maxHp:1350,reinforced:true});
  Object.assign(t,{tier:3,battery:true});
  const [wall,post]=motion.sample(state,[]).structures;
  assert.equal(before[0].hp,800);
  assert.equal(wall.hp,1150);
  assert.equal(wall.open,.5);
  const root=makeCastle(t.team,true);
  dressFort(root,{...post,battery:false},'oath',0);
  const unarmed=root.userData.detail.geometry;
  dressFort(root,post,'oath',0);
  const armed=root.userData.detail.geometry;
  assert.ok(armed.attributes.position.count>unarmed.attributes.position.count);
});

test('All four breached gates leave persistent rubble across every bay without exceeding decal capacity',()=>{
  const state={structures:[],muster:{ledger:{rows:Array.from({length:6},()=>({losses:500}))}}};
  for(const team of ['player','enemy']){
    for(const kind of ['castle','tower','tower','tower','tower','gate','gate']){
      state.structures.push({kind,team,x:team==='player'?-39:39,z:0,hp:0,maxHp:100});
    }
  }
  const marks=roadWear(state);
  assert.equal(marks.length,WALL_WEAR_LIMIT+WEAR_LIMIT);
  for(const z of [-26/3,0,26/3]){
    assert.equal(marks.filter(m=>m.type==='rubble'&&m.z===z&&m.stretch===1.13).length,4);
  }
  assert.deepEqual(roadWear(structuredClone(state)),marks);
  const key=wearKey(state);
  state.structures.at(-1).hp=100;
  assert.notEqual(wearKey(state),key);
  assert.equal(roadWear(state).length,marks.length-4);
});

test('Destruction follows a staged timeline with bounded bursts and no flashes in reduced motion',()=>{
  const a=Object.create(Aftermath.prototype);
  a.scars=Object.create(Scars.prototype);
  a.clear();
  const field={width:40,viewWidth:800,viewHeight:512,center:{x:0,z:0},fallback:true};
  const hit={kind:'collapse',x:0,z:0,team:'enemy',surface:'stone',sourceId:'wall',time:0};
  const frame={structures:[{id:'wall',kind:'gate'}],units:[],effects:[]};
  a.advance(field,new Contacts().read(frame,0,[hit]).hits,.1);
  assert.deepEqual(a.shocks.map(s=>s.z),[0,-26/3,26/3]);
  assert.ok(a.particles.some(p=>p.born>a.time));
  a.clear();
  const finale={...hit,x:90,sourceId:'keep',finale:true};
  a.advance(field,[finale],.1);
  assert.equal(a.shocks.length,6);
  assert.ok(a.shocks.at(-1).born>a.time+.5);
  a.advance(field,[],1.3);
  assert.equal(a.shocks.length,0);
  a.advance(field,Array(80).fill(finale),.1);
  assert.equal(a.shocks.length,24);
  assert.ok(a.particles.length<=360);
  field.reducedMotion=true;
  a.advance(field,[finale],.1);
  assert.equal(a.shocks.length+a.particles.length,0);
});
