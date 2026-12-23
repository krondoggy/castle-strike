import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTION, TROOPS } from '../skirmish/armies.js';
import { LEGEND } from '../src/legends.js';
import { createUnitModel, setUnitDetail } from '../src/unit-models.js';
import { makeCastle, showDamage } from '../src/castle-model.js';
import { equip as promote } from '../skirmish/regalia.js';
import { teams } from '../skirmish/lineup.js';
import { commanderLevel, masteryRank, nextMastery, collection, equip, profile, earn, loadProfile, saveProfile, encounterBonus } from '../skirmish/mastery.js';
import { dressCastle, dressFighter, localLivery, setLivery } from '../skirmish/mastery-colors.js';

function battle(faction='alliance',status='victory'){
  const g=teams({frontier:true,teamSize:1,faction,humans:[0,3]});
  assert.ok(g.command({type:'recruit',id:TROOPS[faction][0].id,slot:48}).ok);
  g.update(35);
  g.state.status=status;
  return g;
}

test('Commanders earn capped time credit, titles and separate faction ranks without touching the battle',()=>{
  const p=profile();
  const g=battle('horde'),before=g.serialize();
  const award=earn(p,g);
  assert.equal(g.serialize(),before);
  assert.equal(award.xp,100);
  assert.equal(p.houses.horde.wins,1);
  assert.equal(p.houses.oath.games,0);
  assert.equal(equip(p,'portrait','blademaster'),false);
  assert.ok(equip(p,'title','wall'));
  const long=battle('horde');
  long.state.time=7200;
  assert.equal(earn(p,long).xp,140);
  assert.equal(commanderLevel(p.xp),2);
  assert.equal(masteryRank(p.houses.horde.xp),2);
  assert.ok(equip(p,'portrait','blademaster'));
  assert.ok(equip(p,'banner','pine'));
  assert.ok(!equip(p,'armor','pine'));
  assert.ok(!equip(p,'title','horde'));
  assert.equal(nextMastery(1000),null);
  earn(p,battle('grove'));
  assert.equal(p.streak,3);
  const lost=earn(p,battle('grove','defeat'));
  assert.equal(lost.xp,40);
  assert.equal(p.streak,0);
  assert.ok(p.honors.includes('streak'));
  assert.equal(p.honors.filter(h=>h==='victor').length,1);
});

test('First clears, sweeps and Emperor feats award the indicated local bonuses',()=>{
  const g=battle('storm'),p=profile();
  g.state.muster.campaign=5;
  const bonus={firstClear:true,allFactions:true,emperorFeat:true};
  assert.equal(encounterBonus({firstClear:true}),50);
  assert.equal(encounterBonus(bonus),225);
  const r=earn(p,g,bonus);
  assert.equal(r.xp,325);
  assert.ok(p.honors.includes('emperor')&&p.honors.includes('feat')&&p.honors.includes('sweep'));
  assert.equal(earn(p,battle(),bonus).extra,0);
  assert.equal(earn(p,battle('oath','defeat'),bonus).extra,0);
});

test('Only the local commander earns combat honors, even when a teammate fields the same engine',()=>{
  for(const faction of FACTION){
    const p=profile(),g=battle(faction,'defeat'),rows=g.state.muster.ledger.rows;
    const service={healing:2500,units:{[LEGEND[faction].id]:{casts:[1,0,0,0]}}};
    Object.assign(rows[1],service);
    assert.deepEqual(earn(p,g).unlocks,[]);
    const next=battle(faction,'defeat');
    Object.assign(next.state.muster.ledger.rows[0],service);
    assert.deepEqual(earn(p,next).unlocks,['Lifebinder','Siege Master']);
    assert.ok(equip(p,'title','healer')&&equip(p,'title','engine'));
  }
});

test('Practice, friendly battles, replay, surrender before combat and unfinished matches cannot farm rewards',()=>{
  const p=profile();
  for(const key of ['practice','friendly','replay']){
    const g=battle();g[key]=true;assert.equal(earn(p,g),undefined);
  }
  const g=battle('undead','defeat');
  g.state.muster.leaders[0].sent=0;
  assert.equal(earn(p,g),undefined);
  assert.equal(earn(p,battle('alliance','playing')),undefined);
  assert.deepEqual(p,profile());
});

test('A local record unlocks mastery rewards for each house and survives disabled or malformed storage',()=>{
  const p=profile();
  for(const faction of FACTION){
    const hero=TROOPS[faction].find(u=>u.hero).id;
    assert.ok(!equip(p,'portrait',hero));
    for(let n=0;n<10;n++)earn(p,battle(faction));
    assert.ok(equip(p,'title',faction));
    assert.ok(equip(p,'portrait',LEGEND[faction].id));
    assert.ok(equip(p,'portrait',hero));
  }
  assert.equal(collection(p,'portrait').filter(o=>!o.lock).length,18);
  assert.ok(equip(p,'title','six'));
  let value;
  const db={getItem:()=>value,setItem:(_,v)=>{value=v;}};
  assert.ok(saveProfile(p,db));
  assert.deepEqual(loadProfile(db),p);
  value='{';
  assert.deepEqual(loadProfile(db),profile());
  value='{"xp":-1,"houses":{"grove":{"xp":1e50}},"worn":{"title":"<img>","armor":"sun"}}';
  assert.deepEqual(loadProfile(db),profile());
  assert.equal(saveProfile(p,{}),false);
});

test('A uniform only changes local color buffers, remains shared and follows promotions and zoom',()=>{
  setLivery({armor:'pine',castle:'iris',banner:'sun'});
  const style=localLivery.uniform({commander:0});
  assert.equal(style.id,'pine');
  assert.equal(localLivery.uniform({commander:1}),undefined);
  assert.equal(localLivery.fort('enemy'),undefined);
  const a=createUnitModel('footman'),b=createUnitModel('footman');
  const joints=r=>r.userData.joints.map(mesh=>mesh.geometry);
  const base=joints(a);
  dressFighter(a,style);
  const styled=joints(a);
  assert.ok(styled.some((g,i)=>g.attributes.color!==base[i].attributes.color));
  assert.ok(styled.every((g,i)=>g.attributes.position===base[i].attributes.position));
  assert.ok(joints(b).every((g,i)=>g===base[i]));
  dressFighter(b,style);
  assert.ok(joints(b).every((g,i)=>g===styled[i]));
  dressFighter(b);
  assert.ok(joints(b).every((g,i)=>g===base[i]));
  for(const compact of [true,'distant',false]){
    setUnitDetail(a,compact);promote(a,{rank:3,branch:1});
    const plain=joints(a);
    dressFighter(a,style);
    assert.ok(joints(a).some((g,i)=>g!==plain[i]));
    dressFighter(a);
    assert.ok(joints(a).every((g,i)=>g===plain[i]));
  }
  const c=makeCastle('player');
  for(const stage of [0,1,2]){
    showDamage(c,stage,0,false);
    const mesh=c.children[0],plain=mesh.geometry;
    dressCastle(c,localLivery.fort('player'));
    assert.notEqual(mesh.geometry,plain);
    dressCastle(c);
    assert.equal(mesh.geometry,plain);
  }
  setLivery({});
});

test('All six rosters and their legendary units have dyeable accents',()=>{
  setLivery({armor:'sun'});
  for(const faction of FACTION)for(const troop of [...TROOPS[faction],LEGEND[faction]]){
    const model=createUnitModel(troop.id),joints=model.userData.joints;
    const before=joints.map(j=>j.geometry.attributes.color);
    dressFighter(model,localLivery.uniform({commander:0}));
    assert.ok(joints.some((j,i)=>j.geometry.attributes.color!==before[i]),troop.id);
  }
  setLivery({});
});
