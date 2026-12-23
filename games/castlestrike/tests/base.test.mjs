import test from 'node:test';
import assert from 'node:assert/strict';
import { teams,resume,earnings,TROOPS,unlock,FACTION,covered } from '../skirmish/lineup.js';
import { works,previewPosition,position,oldSlot,CAPACITY,FILES,RANKS } from '../skirmish/board.js';
import { pack } from '../skirmish/armies.js';
import { legacyCamp,migratedLeader } from './legacy-camp.mjs';

const order=(g,type,params={})=>g.command({type,...params}).ok;
function funded(faction='alliance'){
  const g=teams({faction});
  g.state.gold=g.state.muster.leaders[0].gold=12000;
  return g;
}

test('The right edge leads each ten-wide rank, and both sides deploy all 100 squares',()=>{
  const g=funded(),s=g.state,enemy=s.muster.leaders[3];
  assert.deepEqual([RANKS,FILES,CAPACITY],[10,10,100]);
  for(let i=0;i<CAPACITY;i++){
    assert.ok(order(g,'recruit',{slot:i,id:'footman'}));
    enemy.slots[i]={id:TROOPS[enemy.faction][0].id,rank:1};
  }
  assert.ok(Object.values(works).every(building=>building.x<previewPosition(0,0).x));
  assert.ok(previewPosition(0,0).x<previewPosition(0,RANKS-1).x);
  assert.ok(position(0,0).x<position(0,RANKS-1).x);
  assert.ok(position(3,0).x>position(3,RANKS-1).x);
  assert.ok(!order(g,'move',{slot:CAPACITY-1,to:CAPACITY}));
  assert.ok(order(g,'start'));
  for(const i of [0,3]){
    const wave=s.units.filter(u=>u.commander===i);
    assert.equal(wave.length,CAPACITY);
    assert.equal(new Set(wave.map(u=>u.slot)).size,CAPACITY);
    assert.deepEqual(wave.slice(0,FILES).map(u=>u.slot),[9,19,29,39,49,59,69,79,89,99]);
    assert.equal(new Set(wave.map(u=>u.z)).size,FILES);
    assert.equal(new Set(wave.map(u=>u.x)).size,RANKS);
  }
  g.update(10);
  assert.ok(s.units.every(u=>u.formed&&Math.abs(u.x)<62));
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Sunwall and Pack Hunt use the final file and never wrap around a row edge',()=>{
  const slots=Array(CAPACITY).fill(null);
  slots[90]={id:'archer'};slots[99]={id:'footman'};slots[89]={id:'archer'};
  assert.ok(covered(slots,90));assert.ok(!covered(slots,89));
  slots[90]={id:'grunt'};slots[99]={id:'headhunter'};slots[89]={id:'grunt'};
  assert.ok(pack(slots,90)&&pack(slots,99));assert.ok(!pack(slots,89));
});

test('Each faction buys two keep tiers, opening the Armory then Academy only for that commander',()=>{
  for(const faction of FACTION){
    const g=funded(faction),s=g.state,[l,...others]=s.muster.leaders,before=structuredClone(others);
    const byTier=tier=>TROOPS[faction].filter(d=>unlock(d)===tier);
    assert.deepEqual([1,2,3].map(n=>byTier(n).length),[4,4,2]);
    const id=byTier(1)[0].id;
    assert.ok(order(g,'recruit',{slot:99,id}));
    const tech={tech:'power'};
    assert.ok(!order(g,'forge',tech));assert.ok(!order(g,'skill',{id}));
    for(const d of [...byTier(2),...byTier(3)])assert.ok(!order(g,'recruit',{id:d.id,slot:1}));
    const bank=s.gold;
    assert.ok(order(g,'keep'));assert.equal(s.gold,bank-320);assert.equal(l.keep,2);
    assert.ok(order(g,'forge',tech));assert.ok(!order(g,'skill',{id}));
    for(const [slot,d] of byTier(2).entries())assert.ok(order(g,'recruit',{id:d.id,slot}));
    for(const d of byTier(3))assert.ok(!order(g,'recruit',{id:d.id,slot:4}));
    const gold=s.gold;
    assert.ok(order(g,'keep'));assert.equal(s.gold,gold-540);assert.equal(l.keep,3);
    assert.ok(!order(g,'keep'));assert.ok(order(g,'skill',{id}));
    for(const [j,d] of byTier(3).entries())assert.ok(order(g,'recruit',{id:d.id,slot:j+byTier(2).length}));
    assert.deepEqual(others,before);
    assert.equal(resume(g.serialize()).serialize(),g.serialize());
    const replay=funded(faction);
    for(const entry of s.muster.log)assert.ok(replay.command(entry).ok);
    assert.equal(replay.serialize(),g.serialize());
    for(const corrupt of [a=>a.keep=2,a=>a.keep=4,a=>a.mines=[1],a=>a.slots.pop()]){
      const invalid=JSON.parse(g.serialize());corrupt(invalid.muster.leaders[0]);assert.throws(()=>resume(invalid));
    }
  }
});

test('Wave numbers do not unlock recruits and AI bases spend their own mine income',()=>{
  const g=teams(),s=g.state,[l,...others]=s.muster.leaders;
  assert.ok(!order(g,'keep'));
  assert.ok(order(g,'mine',{site:1}));assert.ok(order(g,'recruit',{slot:23,id:'footman'}));
  assert.equal(earnings(s,0),53);assert.equal(earnings(s,1),40);
  assert.ok(order(g,'start'));
  for(let i=0;i<4;i++)g.update(55);
  assert.ok(s.wave>=6&&s.gold>860);assert.equal(l.keep,1);
  assert.ok(!order(g,'recruit',{slot:42,id:'gryphon'}));
  assert.ok(!order(g,'forge',{tech:'power'}));assert.ok(!order(g,'skill',{id:'footman'}));
  assert.ok(others.every(a=>a.mines!==l.mines&&a.mines[0]===1));
  assert.ok(others.some(a=>a.keep===2));
  assert.ok(order(g,'keep'));assert.ok(order(g,'keep'));
  assert.ok(order(g,'recruit',{slot:42,id:'gryphon'}));
  const saved=resume(g.serialize());
  saved.update(50);g.update(50);assert.equal(saved.serialize(),g.serialize());
});

test('Legacy match preserves both flanks, training, mine ownership and moves',()=>{
  const g=funded();
  order(g,'keep');order(g,'keep');order(g,'mine',{site:0});
  order(g,'recruit',{slot:0,id:'archer'});order(g,'recruit',{slot:99,id:'footman'});
  order(g,'move',{slot:0,to:9});order(g,'skill',{id:'footman'});order(g,'start');
  const save=legacyCamp(g,6),copy=resume(save);
  assert.equal(oldSlot(0),0);assert.equal(oldSlot(4),5);assert.equal(oldSlot(14),47);
  assert.deepEqual(copy.state.muster.leaders[0],migratedLeader(g.state.muster.leaders[0]));
  const log=structuredClone(g.state.muster.log);
  log.find(e=>e.slot===99).slot=47;
  log.find(e=>e.type==='move').to=5;
  assert.deepEqual(copy.state.muster.log,log);
  assert.deepEqual(copy.state.muster.leaders[1].mines,[0,0]);
  assert.equal(copy.serialize(),resume(copy.serialize()).serialize());
});
