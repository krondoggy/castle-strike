import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume} from '../skirmish/lineup.js';
import {HERO_OPTIONS} from '../skirmish/armies.js';
import {HEROES} from '../skirmish/heroes.js';
import {DUEL_SKILLS} from '../skirmish/duel-skills.js';
import {drainBattleCues} from '../skirmish/battle-cues.js';
import {autoCast,BASICS,laneCooldown} from '../skirmish/lane-spells.js';
import {SPELL_TIER,XP_THRESHOLDS} from '../skirmish/lane-training.js';
import {inspectUnit} from '../skirmish/inspection.js';
import {serviceSheet} from '../skirmish/reports.js';

function deployment(d){
  const game=teams({frontier:true,teamSize:1,faction:d.faction,opponentFaction:'alliance',humans:[0,3]});
  const order=(cmd,seat=0)=>assert.ok(game.command(cmd,seat).ok,cmd.type+' '+cmd.id);
  for(let i=0;i<5;i++)game.update(35);
  order({type:'hero',id:d.id});order({type:'hero',id:'paladin'},3);
  game.state.muster.leaders[0].heroXp=XP_THRESHOLDS[2];
  for(const choice of [1,2,3])order({type:'learn',tier:SPELL_TIER,choice});
  order({type:'recruit',id:'footman',slot:41},3);
  game.update(35);
  const s=game.state,u=s.units.find(t=>t.commander===0),target=s.units.find(t=>t.unitId==='footman');
  s.units=[u,target];
  // Give a durable, low damage opponent to each hero without buying any
  // research. The simulation runs the same autonomous casts as a real game.
  // Open below half health so a protective spell gets priority before
  // the hero's Academy special or innate shield can cover the same hit.
  Object.assign(u,{x:-.8,z:0,hp:u.maxHp*.42,formed:false});
  Object.assign(target,{x:.8,z:0,hp:8000,maxHp:8000,damage:1,specialReady:s.time+12,formed:false});
  return {game,s,u,target};
}
test('Each of the six factions exposes five complete spellbooks',()=>{
  assert.equal(Object.keys(HERO_OPTIONS).length,6);
  const seen=new Set();
  for(const [faction,choices] of Object.entries(HERO_OPTIONS)){
    assert.equal(choices.length,5);
    for(const d of choices){
      const kit=DUEL_SKILLS[d.id];
      assert.equal(d.faction,faction);
      assert.ok(kit.trait.name&&kit.trait.text);
      assert.equal(kit.r.name,HEROES[d.id].name);
      assert.equal(new Set([...BASICS,'r'].map(k=>kit[k].name)).size,4);
      seen.add(d.id);
    }
  }
  assert.equal(seen.size,30);
});

for(const d of Object.values(HERO_OPTIONS).flat())test(d.name+' auto-casts all three learned basic spells without player orders',()=>{
  const {game,s,u}=deployment(d),m=s.muster,kit=DUEL_SKILLS[d.id];
  assert.equal(u.heroStage,1);
  const count=m.log.length;
  for(const action of ['move','q','w','e','r','dash','stop'])
    assert.equal(game.command({type:'duel',action,x:2,z:1}).ok,false);
  const replica=resume(game.serialize());
  const cues=[];
  for(let i=0;i<75;i++){
    game.update(.1);
    cues.push(...drainBattleCues(s).filter(e=>e.source.id===u.id&&BASICS.includes(e.id)));
  }
  replica.update(7.5);
  // A single long frame can leave a sub-nanosecond floating point remainder.
  const {accumulator,...snapshot}=JSON.parse(game.serialize());
  const {accumulator:other,...resumed}=JSON.parse(replica.serialize());
  assert.ok(Math.abs(accumulator-other)<1e-10);
  assert.deepEqual(resumed,snapshot);
  assert.equal(m.log.length,count);
  const sheet=serviceSheet(inspectUnit(s,u.id));
  for(const k of BASICS){
    const spells=cues.filter(c=>c.id===k);
    assert.ok(spells.length>0&&spells.every(c=>c.targets.length),k);
    assert.equal(m.ledger.rows[0].heroCasts[k],spells.length);
    assert.ok(sheet.includes(kit[k].name));
    for(let i=1;i<spells.length;i++)assert.ok(spells[i].at-spells[i-1].at>=laneCooldown(kit[k])-.001);
  }
  assert.ok(cues.every((e,i)=>!i||e.at>=cues[i-1].at+.999));
  assert.equal(u.ultimateUsed,undefined);
  assert.ok(resume(game.serialize()));
});

test('Garron holds Iron litany for a weaker shield or a debuff that needs cleansing',()=>{
  const {s,u,target}=deployment(HERO_OPTIONS.oath.find(d=>d.id==='garron'));
  const tools={def:()=>({canHitAir:false}),nearby:()=>[u],distance:()=>2,
    cleanse:(ally,field)=>{ally[field].length=0;},ward:()=>assert.fail('A strong ward should stay intact')};
  u.laneSpells={next:0,w:0,q:s.muster.tick+10,e:s.muster.tick+10};
  u.shield=100;
  assert.equal(autoCast(s,u,target,tools),undefined);
  assert.equal(u.laneSpells.w,0);
  u.poisonTime=1;u.poisons.push({amount:5});
  assert.equal(autoCast(s,u,target,tools),'w');
  assert.equal(u.poisons.length,0);
  assert.equal(u.shield,100);
});

test('No empty casts against a building or while stunned, and malformed spell timers fail restore',()=>{
  const {game,s,u,target}=deployment(HERO_OPTIONS.alliance[1]);
  const tools={def:()=>({canHitAir:true})};
  assert.equal(autoCast(s,u,s.structures[0],tools),undefined);
  u.stunTime=.5;
  assert.equal(autoCast(s,u,target,tools),undefined);
  u.stunTime=0;game.update(.2);
  const copy=JSON.parse(game.serialize());
  copy.units.find(t=>t.id===u.id).laneSpells.w=copy.muster.tick+99999;
  assert.throws(()=>resume(JSON.stringify(copy)));
});
