import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teams,firstWave,resume} from '../skirmish/lineup.js';
import {FIELD_CARDS} from '../skirmish/armies.js';
import {budgets,TROOP_IDS} from './equal-gold.mjs';

function setup(fieldV2=true){
  const g=teams({fieldV2,frontier:true,direct:true,teamSize:1,humans:[0,3],
    faction:'alliance',opponentFaction:'horde',seed:23});
  const s=g.state;
  s.gold=s.enemy.gold=5000;
  for(const l of s.muster.leaders){l.keep=3;l.gold=5000;}
  return g;
}
function recruit(g,id,slot,seat=0){
  const result=g.command({type:'recruit',id,slot},seat);
  assert.ok(result.ok,result.message);
}

test('Both sides deploy with the same speeds and weapon ranges shown in the guide',()=>{
  const g=setup();
  for(const [id,slot,seat] of [['knight',39,0],['gryphon',49,0],['ballista',59,0],
    ['wyvern',39,3],['raider',49,3],['demolisher',59,3]])recruit(g,id,slot,seat);
  g.update(35);
  assert.equal(g.state.units.length,6);
  for(const u of g.state.units){
    assert.equal(u.speed,3.84,u.unitId);
    assert.equal(u.speed,FIELD_CARDS[u.unitId].speed);
    assert.equal(u.range,FIELD_CARDS[u.unitId].range);
  }
  assert.deepEqual(['gryphon','wyvern','ballista'].map(id=>FIELD_CARDS[id].range),[7.1,7.8,11.4]);
});

test('Storm hammers applies one splash hit and preserves the prior rules for old recordings',()=>{
  for(const [fieldV2,upgrade,ratio] of [[true,false,0],[true,true,.35],[false,false,.4],[false,true,.75]]){
    const g=setup(fieldV2),s=g.state;
    recruit(g,'gryphon',49);
    if(upgrade)assert.ok(g.command({type:'skill',id:'gryphon'}).ok);
    for(const slot of [49,59])recruit(g,'grunt',slot,3);
    g.update(firstWave(s.muster));
    const [a,b,c]=s.units;
    a.x=-3;b.x=c.x=2;b.z=a.z=0;c.z=1.75;
    for(let t=0;t<25&&b.hp===b.maxHp&&c.hp===c.maxHp;t++)g.update(.1);
    const hits=[b,c].map(u=>u.maxHp-u.hp).sort((x,y)=>y-x);
    assert.ok(hits[0]>0);
    assert.ok(Math.abs(hits[1]/hits[0]-ratio)<1e-6);
  }
});

test('Castle and tower fire at their respective cadence and can resume during a volley',()=>{
  for(const [kind,damage,interval,type] of [['castle',170,.5,'hero'],['tower',40,.3,'normal']]){
    const g=setup(),s=g.state;
    recruit(g,'grunt',49,3);
    g.update(35);
    const b=s.structures.find(x=>x.team==='player'&&x.kind===kind),u=s.units[0];
    u.x=b.x+8;u.z=0;
    g.update(.1);
    const shot=s.pendingAttacks.find(a=>a.sourceId===b.id);
    assert.ok(shot);
    assert.equal(shot.damage,damage);
    assert.equal(shot.range,10);
    assert.equal(shot.attackType,type);
    assert.equal(b.nextAttackAt,shot.startedAt+interval);
    const copy=resume(g.serialize());
    g.update(1);copy.update(1);
    assert.equal(copy.serialize(),g.serialize());
    assert.ok(u.hp<u.maxHp);
  }
});

test('Mirror budgets use identical army sizes and let cheap recruits spend their full allowance',()=>{
  for(const a of TROOP_IDS)for(const b of TROOP_IDS){
    assert.deepEqual(budgets(a,b,2400),budgets(b,a,2400).reverse());
  }
  assert.ok(budgets('ghoul','knight',2400)[0]>=25);
});
