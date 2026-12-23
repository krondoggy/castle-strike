import test from 'node:test';
import assert from 'node:assert/strict';
import { UNIT_MAP, ABILITY_RULES } from '../src/data.js';
import { CHAMPIONS } from '../src/champions.js';
import { CARDS, HERO_OPTIONS } from '../skirmish/armies.js';
import { HEROES } from '../skirmish/heroes.js';
import { DUEL_SKILLS } from '../skirmish/duel-skills.js';
import { PATHS } from '../skirmish/veterans.js';
import { LESSONS, SPECIALS, takeCasts } from '../skirmish/specials.js';
import { teams, resume } from '../skirmish/lineup.js';

test('Every added hero has its own base trait, special, three follow-ups and separate talent and promotion trees',()=>{
  const unique=names=>assert.equal(new Set(names.map(n=>n.toLowerCase())).size,names.length);
  const all=Object.values(HERO_OPTIONS).flat();
  assert.equal(all.length,30);
  for(const options of Object.values(HERO_OPTIONS))assert.equal(options.length,5);
  unique(all.map(h=>h.abilityId));
  unique(all.map(h=>HEROES[h.id].name));
  for(const {id} of all)assert.equal(DUEL_SKILLS[id].r.name,HEROES[id].name);
  unique(all.flatMap(h=>HEROES[h.id].paths.flatMap(p=>[p.name,...p.leaves.map(c=>c.name)])));
  unique([...Object.values(SPECIALS),...Object.values(LESSONS).flat()].map(s=>s.name));
  for(const h of Object.values(CHAMPIONS)){
    assert.equal(UNIT_MAP[h.id],h);
    assert.equal(CARDS[h.id],h);
    assert.equal(ABILITY_RULES[h.abilityId].text,h.text);
    assert.equal(PATHS[h.id].length,2);
    assert.equal(LESSONS[h.id].length,3);
    assert.deepEqual(HEROES[h.id].paths.map(p=>p.leaves.length),[2,2]);
    assert.equal(HERO_OPTIONS[h.faction][0].id,h.baseHero);
  }
});

test('Hero attacks respect firing direction, status setup, armor, isolation and target priority',()=>{
  const r=ABILITY_RULES;
  const source={x:-1,z:0,id:'caster',hp:500,maxHp:1000,team:'player'};
  const target={x:0,z:0,id:'foe',hp:500,maxHp:1000,team:'enemy'};
  const rear={...target,id:'behind',x:2,damage:55},flank={...target,id:'side',x:1,z:4,damage:42};
  const nearby=()=>[target,flank,rear],distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const p={source,target,damage:100,type:'piercing',attack:{attackNumber:2}};
  const tools={nearby,distance,def:t=>({role:t===rear?'flying':'frontline',hero:true}),effect(){}};
  const packets=[];
  r.aurelia.strike(p,packets,tools);
  assert.deepEqual(packets.map(t=>[t.target.id,t.damage]),[['behind',75]]);
  source.x=1;packets.length=0;
  r.aurelia.strike(p,packets,tools);
  assert.equal(packets.length,0);
  r.astrid.strike(p,packets,tools);
  assert.deepEqual(packets.map(t=>[t.target.id,t.damage]),[['behind',85]]);
  packets.length=0;
  r.varka.strike(p,packets,tools);assert.equal(packets.length,0);
  target.poisonTime=3;r.varka.strike(p,packets,tools);
  assert.deepEqual(packets.map(t=>t.damage),[45,45]);
  r.linnet.strike(p);assert.equal(p.damage,100);
  target.slowTime=2;r.linnet.strike(p);assert.equal(p.damage,140);
  p.attack.attackNumber=3;
  r.nyxara.strike(p);assert.equal(p.control,'stun');
  p.damage=100;target.armorBreak=3;r.cassian.strike(p);
  assert.equal(p.damage,135);
  p.damage=100;r.sera.strike(p,packets,tools);assert.equal(p.damage,120);
  p.damage=100;r.sera.strike(p,packets,{...tools,nearby:()=>[target]});
  assert.equal(p.damage,155);
});

test('Guardian and support traits react to wounds, kills and successful roots',()=>{
  const r=ABILITY_RULES;
  const u={id:'ward',team:'player',x:0,z:0,hp:550,maxHp:1000},t={...u,id:'patient',hp:300};
  const foe={...t,team:'enemy',id:'foe'};
  const tools={nearby:()=>[u,t],distance:()=>2,cleanse:(ally,key)=>ally[key]=[],
    heal:(ally,n)=>ally.hp+=n,ward:(source,ally,n)=>ally.shield=n,
    healGroup:(source,list,n)=>list.forEach(ally=>ally.hp+=n)};
  assert.equal(r.drogan.guard(u,{unitId:'archer',range:8}),.7);
  assert.equal(r.drogan.guard(u,foe),1);
  assert.equal(r.drogan.guard(t,foe),.7);
  assert.equal(r.cael.activate(u,foe,tools),true);
  assert.deepEqual([t.hp,t.shield,t.poisons],[385,60,[]]);
  assert.equal(r.orrin.activate(u,foe,tools),true);
  assert.deepEqual([u.shield,t.shield],[90,90]);
  r.vargul.impact({source:u,target:{hp:0}},100,tools);
  assert.deepEqual([u.hp,u.shield],[572,100]);
  u.shield=0;
  assert.equal(r.faelan.activate(u,foe,{...tools,enemy:()=>foe.team,nearby:()=>[foe,{...foe,id:'immune'}],
    applyControl:v=>v.id!=='immune'}),true);
  assert.equal(u.shield,45);
});

test('Bryn rallies heavy hitters, Lucan converts actual damage and Mira splits healing by injury',()=>{
  const {bryn,lucan,mira}=ABILITY_RULES;
  const u={id:'u',hp:100,maxHp:100,damage:70,rallyTime:0,team:'player'};
  const a={...u,id:'a',damage:25,hp:40},b={...u,id:'b',damage:55,hp:10},c={...u,id:'c',damage:80,hp:95};
  const tools={nearby:()=>[a,b,c,u],distance:()=>3,healGroup:(_,list,n)=>list.forEach(t=>t.hp=Math.min(t.maxHp,t.hp+n))};
  assert.equal(bryn.activate(u,null,tools),false);
  assert.equal(bryn.activate(u,{team:'enemy'},tools),true);
  assert.deepEqual([u,a,b,c].map(t=>t.rallyTime),[2.5,0,2.5,2.5]);
  lucan.impact({source:u},40,tools);
  assert.deepEqual([a.hp,b.hp,c.hp],[40,30,95]);
  assert.ok(mira.activate(u,null,tools));
  assert.deepEqual([a.hp,b.hp,c.hp],[100,90,95]);
  b.hp=100;c.hp=1;
  assert.ok(mira.activate(u,null,tools));
  assert.equal(c.hp,96);
  c.hp=100;
  assert.equal(mira.activate(u,null,tools),false);
});

test('Razka aims at wounds, Ossian cleaves nearby shields and Mogran only strips scorched ground troops',()=>{
  const {razka,ossian,mogran}=ABILITY_RULES;
  const source={id:'u',team:'player',x:-1};
  const target={id:'t',team:'enemy',x:0,hp:100,maxHp:100};
  const close={...target,id:'c',x:1,shield:20,poisonTime:3},weak={...target,id:'w',x:2,hp:5};
  const air={...target,id:'a',x:.5,poisonTime:2};
  const tools={nearby:(_,team,r,fly=true)=>fly?[target,weak,close,air]:[target,weak,close],
    distance:(a,b)=>Math.abs(a.x-b.x),enemy:()=>target.team,applyStatus:(t,k,n)=>t[k]=n};
  const p={source,target,type:'piercing',damage:100,attack:{attackNumber:1}},hits=[];
  razka.strike(p,hits,tools);
  assert.equal(hits.length,0);
  p.attack.attackNumber=2;
  razka.strike(p,hits,tools);
  ossian.strike(p,hits,tools);
  close.shield=0;
  ossian.strike(p,hits,tools);
  assert.deepEqual(hits.map(h=>[h.target.id,h.damage]),[['w',70],['c',100],['c',50]]);
  razka.strike(p,hits,{nearby:()=>[target]});
  assert.equal(p.damage,140);
  assert.ok(mogran.activate(source,target,tools));
  assert.deepEqual([target,close,weak,air].map(t=>t.poisons),[11,11,11,undefined]);
  assert.deepEqual([target,close,weak,air].map(t=>t.armorBreaks),[undefined,3,undefined,undefined]);
});

test('Vesper spreads curses to the strongest unmarked attacker without shortening an existing curse',()=>{
  const target={curseTime:0,damage:70},weak={curseTime:0,damage:26},strong={curseTime:0,damage:65};
  const tools={nearby:()=>[target,weak,strong]};
  const wail=()=>ABILITY_RULES.vesper.impact({target},40,tools);
  wail();assert.deepEqual([target.curseTime,weak.curseTime,strong.curseTime],[4,0,0]);
  wail();assert.deepEqual([target.curseTime,weak.curseTime,strong.curseTime],[4,0,3]);
  target.curseTime=6;
  wail();assert.deepEqual([target.curseTime,weak.curseTime,strong.curseTime],[6,3,3]);
});

test('Fenrik stuns below half health, Rowth punishes pinned foes and Skadi switches at eight meters',()=>{
  const {fenrik,rowth,skadi}=ABILITY_RULES;
  const source={hp:40,maxHp:100,unitId:'fenrik',range:2,x:0},target={curseTime:0,x:8};
  const packet=()=>({attack:{attackNumber:3},source,target,damage:100});
  const bite=packet();
  fenrik.strike(bite);
  assert.deepEqual([bite.damage,bite.control,bite.duration],[130,'stun',.7]);
  source.hp=50;
  const healthy=packet();
  fenrik.strike(healthy);
  assert.deepEqual([healthy.damage,healthy.control],[125,undefined]);
  assert.equal(rowth.guard(target,source),.75);
  assert.equal(rowth.guard(target,{...source,range:8}),1);
  const claw=packet();
  rowth.strike(claw);assert.equal(claw.damage,100);
  target.rootTime=1;rowth.strike(claw);assert.equal(claw.damage,135);
  const tools={distance:(a,b)=>Math.abs(a.x-b.x),applyStatus:(t,k,n)=>t[k]=n};
  const far=packet();
  skadi.strike(far,[],tools);skadi.impact(far,far.damage,tools);
  assert.deepEqual([far.damage,target.slows],[140,undefined]);
  target.x=7.99;
  const close=packet();
  skadi.strike(close,[],tools);skadi.impact(close,close.damage,tools);
  assert.deepEqual([close.damage,target.slows],[100,.45]);
});

test('Garron earns his ward on the third hit and Ilyra counters active shields',()=>{
  const {garron,ilyra}=ABILITY_RULES;
  const source={shield:0},p={source,damage:100,attack:{attackNumber:2}};
  const tools={ward:(_,t,n)=>t.shield=n,applyStatus:(t,k,n)=>t[k]=n};
  garron.impact(p,100,tools);assert.equal(source.shield,0);
  p.attack.attackNumber=3;garron.impact(p,100,tools);
  garron.strike(p);
  assert.deepEqual([source.shield,p.damage],[100,125]);
  const counter={target:source,damage:100};
  ilyra.strike(counter);ilyra.impact(counter,30,tools);
  assert.deepEqual([counter.damage,source.armorBreaks],[150,undefined]);
  source.shield=0;
  ilyra.impact(counter,30,tools);assert.equal(source.armorBreaks,2);
});

for(const {id,name,faction} of Object.values(CHAMPIONS))test('Legacy '+name+' can train and perform a full combo after the free draft',()=>{
  const g=teams({frontier:true,evolution:false,faction,teamSize:1,humans:[0,3],opponentFaction:'alliance'});
  const s=g.state,l=s.muster.leaders[0];
  const order=cmd=>{const result=g.command(cmd);assert.ok(result.ok,result.message);};
  for(let i=0;i<5;i++)g.update(35);
  order({type:'hero',id});
  assert.ok(g.command({type:'hero',id:'paladin'},3).ok);
  order({type:'talent',id,branch:2,capstone:2});
  assert.equal(l.keep,1);
  s.gold=l.gold=5000;l.lumber=2000;
  order({type:'keep'});order({type:'keep'});
  for(let i=0;i<3;i++)order({type:'skill',id});
  const slot=l.slots.findIndex(p=>p?.id===id);
  order({type:'upgrade',slot});order({type:'upgrade',slot,branch:1});
  assert.ok(g.command({type:'recruit',id:'footman',slot:41},3).ok);
  g.update(35);
  const u=s.units.find(t=>t.commander===0),target=s.units.find(t=>t.unitId==='footman');
  s.units=[u,target];
  Object.assign(u,{x:-.8,z:0,hp:u.maxHp*.4,formed:false});
  Object.assign(target,{x:.8,z:0,hp:8000,maxHp:8000,damage:1,specialReady:s.time+12,formed:false});
  const replay=resume(g.serialize());
  const sequence=[];
  for(let i=0;i<65;i++){
    g.update(.1);replay.update(.1);
    for(const move of takeCasts(s).filter(c=>c.sourceId===u.id)){
      assert.ok(move.targets.length||move.allies.length,move.name);
      sequence.push(move.name);
    }
  }
  assert.deepEqual(sequence,[SPECIALS[id].name,...LESSONS[id].map(m=>m.name)]);
  assert.deepEqual(l.slots[slot].service.casts,[1,1,1,1]);
  assert.equal(g.serialize(),replay.serialize());
  assert.ok(resume(g.serialize()));
});
