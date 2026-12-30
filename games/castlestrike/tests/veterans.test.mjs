import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, spent } from '../skirmish/lineup.js';
import { REGULAR_CARDS as CARDS, CARDS as ALL_CARDS, profile } from '../skirmish/armies.js';
import { inspectUnit } from '../skirmish/inspection.js';
import { PATHS, benefits, veteran, modifyHits, cooldownOf } from '../skirmish/veterans.js';
import { takeCasts, SPECIALS } from '../skirmish/specials.js';
import { fighterRecord } from '../skirmish/ledger.js';
import { equip } from '../skirmish/regalia.js';
import { ranges } from '../skirmish/ranges.js';
import { createUnitModel } from '../src/unit-models.js';
import { scoreboard } from '../skirmish/reports.js';

const act=(g,type,args={})=>{
  const result=g.command({type,...args});
  assert.ok(result.ok,result.message);
};
const buy=(g,id,slot)=>act(g,'recruit',{id,slot});
const promote=(g,slot,branch)=>act(g,'upgrade',{slot,branch});
const plan=(s,slot)=>inspectUnit(s,{commander:0,slot});
const fund=(s,n=20000)=>{s.gold=s.muster.leaders[0].gold=n;};

test('Every unit has two distinct paths with working casts, matching previews and save support',()=>{
  const profiles=Object.values(ALL_CARDS).filter(d=>!d.legendary&&!d.camp);
  assert.deepEqual(Object.keys(PATHS).sort(),profiles.map(d=>d.id).sort());
  const names=new Set();
  for(const d of profiles){
    const id=d.id;
    for(const branch of [1,2]){
      const v=veteran(id,branch);
      names.add(v.name);
      assert.equal(benefits(v).length,2);
      const game=teams({faction:d.faction,seed:2}),s=game.state;
      fund(s);
      const l=s.muster.leaders[0];
      l.keep=3;l.forge={haste:2,power:3,health:1};
      if(d.baseHero){
        // Additional heroes have no shop entry. Seed the same price basis
        // for this legacy promotion-cost and deployment fixture.
        l.slots[23]={id,rank:1};
        l.gold-=d.cost;
        s.gold=l.gold;
      }else buy(game,id,23);
      promote(game,23);promote(game,23,branch);
      assert.equal(s.gold,20000-spent(l.slots[23]));
      const preview=plan(s,23);
      assert.equal(preview.branch,branch);
      act(game,'start');
      const [u,target]=s.units;
      assert.equal(u.branch,branch);
      for(const key of ['damage','range','armor','maxHp'])assert.equal(u[key],preview.stats[key]);
      assert.equal(u.attackSpeed,preview.stats.attackInterval);
      s.units=[u,target];
      Object.assign(u,{x:-.76,z:0,hp:u.maxHp*.45});
      Object.assign(target,{x:.76,z:0,hp:4500,maxHp:4500,damage:1,specialReady:10});
      let cast;
      for(let n=0;n<60&&!cast;n++){
        game.update(.1);
        cast=takeCasts(s).find(c=>c.sourceId===u.id);
      }
      assert.ok(cast,v.name+' cast');
      assert.ok(Math.abs(u.specialReady-s.time-cooldownOf(SPECIALS[id].seconds,v))<1e-6);
      if(v.guard)assert.ok(u.shield>0,v.name);
      if(v.mend)assert.ok(fighterRecord(s,u.id).healing>0,v.name);
      const restored=resume(game.serialize());
      assert.equal(plan(restored.state,23).branch,branch);
      assert.equal(inspectUnit(restored.state,u.id).branch,branch);
    }
  }
  assert.equal(names.size,profiles.length*2);
});

test('Promotion is atomic, follows the recruit through swaps and leaves the current wave alone',()=>{
  const g=teams({faction:'alliance'}),s=g.state;fund(s);
  buy(g,'footman',23);buy(g,'footman',19);
  promote(g,23);promote(g,19);
  act(g,'start');
  const first=s.units.find(u=>u.slot===23&&u.commander===0);
  for(const branch of [undefined,0,-1,3,'1',true]){
    const before=g.serialize();
    assert.equal(g.command({type:'upgrade',slot:23,branch}).ok,false);
    assert.equal(g.serialize(),before);
  }
  promote(g,23,1);promote(g,19,2);
  assert.equal(g.command({type:'upgrade',slot:23,branch:2}).ok,false);
  act(g,'move',{slot:23,to:19});
  assert.equal(plan(s,19).branch,1);
  assert.equal(plan(s,23).branch,2);
  assert.equal(first.branch,undefined);
  assert.equal(first.maxHp,profile('footman',2).maxHp);
  assert.equal(s.muster.log.at(-2).branch,2);
  const poisoned=JSON.parse(g.serialize());
  poisoned.muster.leaders[0].slots[19].branch=3;
  assert.throws(()=>resume(JSON.stringify(poisoned)));
  const legacy=JSON.parse(g.serialize());
  delete legacy.muster.ledger;
  for(const l of legacy.muster.leaders)for(const p of l.slots.filter(Boolean)){delete p.service;delete p.branch;}
  const old=resume(JSON.stringify(legacy)),gold=old.state.gold;
  promote(old,19,1);
  assert.equal(old.state.gold,gold);
  assert.equal(old.state.muster.ledger.since,s.time);
});

test('Dawnblade cleave is limited to two nearby troops, never recurses and honors target type',()=>{
  const target={team:'enemy',x:0,z:0,id:'t',hp:100,maxHp:100};
  const others=[1,3,2].map(x=>({...target,x,id:'t'+x}));
  const p={damage:100,type:'normal',target,attack:{unitId:'footman'},source:{branch:2},main:true};
  const hits=[p];
  modifyHits(hits,(_u,_team,r,air)=>{assert.equal(air,false);assert.equal(r,3);return [target,...others];},()=>null,CARDS);
  assert.deepEqual(hits.map(h=>[h.target.id,h.damage]),[['t',100],['t1',36],['t2',36]]);
});

test('Delayed poison, shields, deaths and revenue survive save and resume without crediting a replacement',()=>{
  const g=teams({faction:'alliance',seed:2}),s=g.state;
  buy(g,'archer',21);buy(g,'footman',23);act(g,'start');
  const [guard,archer]=s.units;
  const victim=s.units.find(u=>u.team==='enemy'&&u.unitId!=='skeleton');
  assert.equal(archer.shield,70);
  const poison=(source,target,n)=>target.poisons.push({sourceId:source.id+'-special',unitId:source.unitId,team:source.team,amount:n,expiresAt:3});
  poison(victim,archer,12);
  poison(guard,victim,100);
  victim.hp=120;
  guard.hp=0;
  act(g,'move',{slot:23,to:4});
  g.update(1);
  const copy=resume(g.serialize());
  for(const x of [g,copy])x.update(9.2);
  assert.equal(g.serialize(),copy.serialize());
  const row=s.muster.ledger.rows[0];
  // The undead target regenerates between poison ticks.
  const healed=s.muster.ledger.rows[3].healing;
  assert.ok(healed>0&&Math.abs(row.damage-(120+healed))<1e-7);
  assert.equal(row.kills,1);
  assert.equal(plan(s,4).record.damage,row.damage);
  assert.equal(plan(s,4).record.kills,1);
  assert.ok(row.blocked>0&&row.blocked<70);
  assert.equal(row.blocked,plan(s,21).record.blocked);
  assert.equal(row.earned,40);
  assert.equal(fighterRecord(s,guard.id),null);
  fund(s);act(g,'sell',{slot:4});buy(g,'footman',4);
  assert.equal(plan(s,4).record,undefined);
});

test('Scoreboard hides unrevealed enemy purchases and preserves the launch snapshot',()=>{
  const g=teams({faction:'alliance'}),s=g.state;
  buy(g,'footman',23);
  assert.equal(scoreboard(s,false).match(/Unrevealed/g).length,3);
  act(g,'start');
  const first=scoreboard(s,false);
  assert.equal(first.match(/Unrevealed/g).length,2);
  s.muster.leaders[3].slots.fill(null);
  assert.equal(scoreboard(s,false),first);
  assert.ok(scoreboard(s,true).includes('history-plot'));
});

test('Gear is shared by rank without overwriting base models, including beasts and siege',()=>{
  for(const d of Object.values(CARDS)){
    const a=createUnitModel(d.model),b=createUnitModel(d.model);
    const meshes=Object.values(a.userData.limbs);
    const base=meshes.map(m=>m.geometry);
    for(const branch of [1,2]){
      equip(a,{rank:3,branch});
      assert.ok(meshes.some((m,i)=>m.geometry!==base[i]),d.id);
      for(const m of meshes){
        assert.ok(Number.isFinite(m.geometry.boundingSphere.radius));
        const attrs=m.geometry.attributes;
        for(const attr of Object.values(attrs))assert.equal(attr.count,attrs.position.count);
      }
      assert.ok(Object.values(b.userData.limbs).every((m,i)=>m.geometry===base[i]));
    }
    equip(a,{rank:1});
    assert.ok(meshes.every((m,i)=>m.geometry===base[i]));
  }
  assert.deepEqual(ranges('paladin',2).map(r=>r.radius),[2,7]);
  assert.equal(ranges('druid',9).at(-1).name,'Wild Bloom');
});
