import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, WAVE } from '../skirmish/lineup.js';
import { perspective } from '../skirmish/perspective.js';
import { createLedger } from '../skirmish/ledger.js';
import { drainBattleCues } from '../skirmish/battle-cues.js';
import { synergyDeath, synergyHits, synergyStatus, shieldWall, growThickets, thicketRadius, validSynergies } from '../skirmish/synergies.js';

function field(faction,enemy='alliance'){
  const leaders=[faction,faction,faction,enemy,enemy,enemy].map(faction=>({faction}));
  const s={units:[],time:10,muster:{teamSize:3,battlePlans:true,leaders,tick:100}};
  function add(unitId,commander,x,extra={}){
    const unit={id:'u'+(s.units.length+1),unitId,commander,team:commander<3?'player':'enemy',
      hp:100,maxHp:100,x,z:0,range:2,...extra};
    s.units.push(unit);
    return unit;
  }
  const nearby=(u,team,radius)=>s.units.filter(v=>v.hp>0&&v.team===team&&Math.hypot(u.x-v.x,u.z-v.z)<=radius);
  function hit(source,target,extra={}){
    const packets=[{source,target,damage:100,main:true,attack:{unitId:source.unitId},...extra}];
    synergyHits(s,packets,nearby);
    return packets;
  }
  const damage=(...args)=>+hit(...args)[0].damage.toFixed(5);
  const death=(u,killer)=>{u.hp=0;synergyDeath(s,u,killer,nearby);};
  return {s,m:s.muster,add,hit,damage,death};
}

test('Shield wall needs two living Sunward infantry within 4m and only reduces ranged attacks once',()=>{
  const {s,add,damage}=field('alliance');
  const target=add('archer',0,0),front=add('footman',1,-4),pike=add('spearman',0,4.01);
  const bow=add('archer',3,3,{range:10});
  add('footman',3,2);
  add('knight',0,1);
  assert.equal(shieldWall(s,target),false);
  pike.x=4;
  assert.equal(damage(bow,target),90);
  assert.deepEqual(synergyStatus(s,target),['Shield wall']);
  add('footman',1,2);
  assert.equal(damage(bow,target),90);
  assert.equal(damage(bow,target,{main:false,splash:true}),90);
  assert.equal(damage(bow,target,{attack:null,type:'magic'}),100);
  assert.equal(damage({...bow,range:3},target),100);
  assert.equal(damage(bow,{kind:'gate',team:'player',x:0,z:0}),100);
  front.hp=pike.hp=0;
  assert.equal(damage(bow,target),100);
});

test('Blood hunt picks the three nearest Cinderclan troops, caps at two stacks, and restarts after five seconds',()=>{
  const {s,m,add,damage,death}=field('horde');
  const fourth=add('grunt',0,-5),third=add('headhunter',0,4),second=add('raider',1,3),first=add('grunt',0,2);
  const ally=add('knight',2,1),foe=add('spearman',3,0);
  const kill=()=>death(add('archer',3,0),0);
  kill();
  for(const u of [first,second,third])assert.equal(damage(u,foe),106);
  for(const u of [fourth,ally])assert.equal(damage(u,foe),100);
  m.tick+=49;
  kill();kill();
  assert.equal(damage(first,foe),112);
  assert.deepEqual(synergyStatus(s,first),['Blood hunt ×2']);
  assert.ok(validSynergies(s));
  first.hunt.stacks++;
  assert.equal(validSynergies(s),false);
  first.hunt.stacks--;
  m.tick+=50;
  assert.equal(damage(first,foe),100);
  kill();
  assert.equal(damage(first,foe),106);
});

test('Grave tide credits the killer’s commander on either side, affects only its summons and caps at three souls',()=>{
  for(const seat of [0,3]){
    const {s,m,add,damage,death}=field('undead','undead');
    const foeSeat=3-seat,foe=add('ghoul',foeSeat,0);
    const summon=add('skeleton',seat,0,{summonedBy:'u5'}),other=add('skeleton',seat+1,0,{summonedBy:'u6'});
    const troop=add('skeleton',seat,0);
    for(const expected of [115,130,145,145]){
      death(add('ghoul',foeSeat,0),seat);
      assert.equal(damage(summon,foe),expected);
      assert.equal(damage(troop,foe),100);
      assert.equal(damage(other,foe),100);
    }
    assert.deepEqual(synergyStatus(s,summon),['Grave tide ×3']);
    assert.ok(validSynergies(s));
    m.tick+=120;
    assert.equal(damage(summon,foe),100);
    death(add('ghoul',foeSeat,0),seat);
    assert.equal(damage(summon,foe),115);
    m.leaders[seat].reaping.stacks=4;
    assert.equal(validSynergies(s),false);
  }
});

test('Living ground expands, heals the four lowest health fractions, and waits ten seconds before planting again',()=>{
  const {s,m,add,hit}=field('grove');
  const oak=add('oak',0,0),foe=add('footman',3,0,{hp:50});
  const low=[20,30,40,50].map(hp=>add('dryad',0,1,{hp}));
  const high=add('nightcat',1,0,{hp:55}),outer=add('druid',1,6,{hp:10});
  const dead=add('oak',0,2,{hp:0});
  const heal=(source,targets,n)=>{assert.equal(source.id,oak.id);for(const u of targets)u.hp+=n;};
  hit(oak,{kind:'gate'});
  hit(oak,foe,{main:false,splash:true});
  hit({...oak,summonedBy:'u5'},foe);
  assert.equal(m.thickets,undefined);
  hit(oak,foe);
  hit(low[0],foe);
  assert.equal(m.thickets.length,1);
  const p=m.thickets[0];
  assert.equal(thicketRadius(m,p),2);
  assert.ok(validSynergies(s));
  m.tick+=10;
  growThickets(s,heal);
  assert.deepEqual(low.map(u=>u.hp),[25,35,45,55]);
  assert.deepEqual([high.hp,outer.hp,dead.hp,foe.hp],[55,10,0,50]);
  assert.deepEqual(synergyStatus(s,outer),[]);
  for(let age=11;age<=60;age++){
    m.tick=p.born+age;
    growThickets(s,heal);
  }
  assert.equal(thicketRadius(m,p),6);
  assert.equal(outer.hp,20);
  assert.deepEqual(synergyStatus(s,outer),['Living ground']);
  const hp=low[0].hp;
  for(let age=61;age<=100;age++){
    m.tick=p.born+age;
    growThickets(s,heal);
    if(age<100){hit(oak,foe);assert.equal(m.thickets[0].born,p.born);}
  }
  assert.equal(low[0].hp,hp);
  assert.equal(m.thickets,undefined);
  hit(oak,foe);
  assert.equal(m.thickets[0].born,m.tick);
});

test('Overlapping allied thickets cannot heal the same recipient twice per tick',()=>{
  const {s,m,add,hit}=field('grove');
  const foe=add('footman',3,0),friend=add('dryad',0,0,{hp:40});
  for(const seat of [0,1,2])hit(add('oak',seat,0),foe);
  assert.equal(m.thickets.length,3);
  m.tick+=10;
  growThickets(s,(_,targets,n)=>{for(const u of targets)u.hp+=n;});
  assert.equal(friend.hp,45);
});

test('Conduction requires different attackers, respects the expiry, and arcs once to the nearest living enemy',()=>{
  const {s,m,add,hit}=field('storm');
  const a=add('crag',0,0),b=add('harpoon',1,-1,{range:10});
  const target=add('knight',3,1),far=add('archer',3,4),near=add('archer',4,2);
  add('archer',3,1.5,{hp:0});
  hit(a,target);
  assert.deepEqual(synergyStatus(s,target),['Conductive']);
  assert.equal(hit(a,target).length,1);
  assert.equal(hit(b,target,{main:false,splash:true}).length,1);
  assert.equal(hit({...b,summonedBy:'u1'},target).length,1);
  assert.ok(validSynergies(s));
  m.tick+=29;
  const packets=hit(b,target);
  assert.equal(packets.length,2);
  const arc=packets[1];
  assert.equal(arc.source,b);
  assert.equal(arc.target,near);
  assert.equal(arc.damage,30);
  assert.equal(arc.type,'magic');
  assert.equal(arc.attack,undefined);
  assert.equal(near.staticMark,undefined);
  assert.equal(target.staticMark,undefined);
  hit(a,target);
  m.tick+=30;
  assert.equal(hit(b,target).length,1);
  assert.equal(target.staticMark.id,b.id);
  far.x=near.x=6;
  assert.equal(hit(a,target).length,1);
  assert.equal(drainBattleCues(s).filter(c=>c.id==='tempest').length,1);
});

test('Last testament refreshes a single buff on three nearby allies, even from another faction',()=>{
  const {s,m,add,death,damage}=field('oath');
  const foe=add('footman',3,0),distant=add('vigil',0,5.1);
  const chosen=[add('quarrel',0,1),add('crag',1,2),add('templar',0,5)];
  death(add('vigil',0,0),3);
  for(const u of chosen)assert.equal(damage(u,foe),112);
  assert.equal(damage(distant,foe),100);
  m.tick+=50;
  death(add('vigil',0,0),3);
  assert.equal(damage(chosen[0],foe),112);
  assert.deepEqual(synergyStatus(s,chosen[0]),['Last testament']);
  assert.ok(validSynergies(s));
  m.tick+=60;
  assert.equal(damage(chosen[0],foe),100);
});

function crossing(battlePlans=true){
  const g=teams({quickStart:false,frontier:true,battlePlans,faction:'grove',opponentFaction:'storm',teamSize:1,humans:[0,3],seed:70});
  for(const [seat,id] of [[0,'oak'],[3,'crag']]){
    const result=g.command({type:'recruit',slot:47,id},seat);
    assert.ok(result.ok,result.message);
  }
  g.update(WAVE/10);
  // Put the paid troops in melee contact and let the engine resolve their attacks.
  for(const u of g.state.units)Object.assign(u,{x:u.commander===0?-1:1,z:0,formed:false,hp:u.maxHp-100});
  g.update(1.6);
  return g;
}

test('A living grove and a conductive mark survive a real save, mirror for the eastern player and resume deterministically',()=>{
  const g=crossing(),s=g.state,m=s.muster,oak=s.units.find(u=>u.unitId==='oak');
  const p=m.thickets[0];
  assert.equal(p.id,oak.id);
  assert.ok(oak.staticMark);
  const east=perspective(s,3);
  assert.deepEqual(east.muster.thickets,[{...p,commander:3,team:'enemy',x:-p.x}]);
  assert.ok(validSynergies(east));
  assert.deepEqual(synergyStatus(east,east.units.find(u=>u.id===oak.id)),['Conductive','Living ground']);
  const save=g.serialize(),copy=resume(save);
  assert.ok(copy.serialize()===save);
  const before=m.ledger.rows[0].healing;
  const untilHeal=(p.born+10-m.tick)/10;
  for(const game of [g,copy])game.update(untilHeal);
  assert.equal(m.ledger.rows[0].healing,before+5);
  for(const game of [g,copy])game.update(10);
  assert.ok(copy.serialize()===g.serialize());
});

test('A grove still credits its planter after death and releases the ledger entry after its last heal',()=>{
  const s=crossing().state,m=s.muster,p=m.thickets[0],ledger=createLedger(s);
  s.units=s.units.filter(u=>u.id!==p.id);
  m.tick=p.born+60;
  ledger.cleanup();
  const before=m.ledger.rows[0].healing;
  ledger.record('healing',p,null,5);
  assert.equal(m.ledger.rows[0].healing,before+5);
  m.tick++;
  ledger.cleanup();
  assert.equal(m.ledger.sources[p.id],undefined);
});

test('Legacy matches create no marks or groves and corrupted or duplicate bonuses fail save validation',()=>{
  const legacy=crossing(false).state;
  assert.equal(legacy.muster.thickets,undefined);
  assert.ok(legacy.units.every(u=>!u.staticMark&&!synergyStatus(legacy,u).length));
  const save=crossing().serialize();
  for(const change of [
    s=>delete s.muster.battlePlans,
    s=>s.muster.thickets.push({...s.muster.thickets[0]}),
    s=>s.muster.thickets[0].born=s.muster.tick+1,
    s=>s.muster.thickets[0].commander=3,
    s=>s.muster.thickets[0].x=200,
    s=>s.units.find(u=>u.staticMark).staticMark.until=s.muster.tick+31,
    s=>s.units.find(u=>u.staticMark).staticMark.id='bad',
    s=>s.units[0].testament=s.muster.tick+61,
    s=>s.units[0].hunt={stacks:1,until:s.muster.tick+10},
  ]){
    const bad=JSON.parse(save);change(bad);
    assert.throws(()=>resume(JSON.stringify(bad)));
  }
});
