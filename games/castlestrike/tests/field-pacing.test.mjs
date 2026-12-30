import test from 'node:test';
import assert from 'node:assert/strict';
import {teams, resume, firstWave, timeToWave, bridgeState, earnings} from '../skirmish/lineup.js';
import {CAPACITY, FIELD} from '../skirmish/board.js';
import {bodyRadius} from '../src/tactics.js';

const match=(fieldV2=true)=>teams({frontier:true,direct:true,fieldV2,teamSize:1,
  faction:'alliance',opponentFaction:'alliance',humans:[0,3],seed:23});
function recruit(g,seat,slot,id='footman'){
  const result=g.command({type:'recruit',slot,id},seat);
  assert.ok(result.ok,result.message);
}

for(const [fieldV2,horn,keep,tower,travel] of [[false,30,90,42,32.1],[true,35,62,34,18.8]]){
  test((fieldV2?'Revised':'Original')+' field uses its own defenses, first horn and solo march time',()=>{
    const g=match(fieldV2),s=g.state;
    assert.equal(firstWave(s.muster),horn);
    assert.equal(timeToWave(s),horn);
    assert.deepEqual(s.structures.map(b=>[b.kind,b.x,b.z]),[
      ['castle',-keep,0],['tower',-tower,0],['castle',keep,0],['tower',tower,0],
    ]);
    recruit(g,0,49);
    g.update(horn-.1);
    assert.equal(s.units.length,0);
    g.update(.1);
    assert.equal(s.wave,1);
    assert.equal(s.units.length,1);
    assert.equal(timeToWave(s),35);
    const guard=s.units[0];
    let ticks=0;
    while(guard.x<0&&ticks<350){g.update(.1);ticks++;}
    assert.ok(guard.x>=0,'A front-rank guard should cross before the second march');
    assert.ok(Math.abs(ticks/10-travel)<.21,'Measured '+ticks/10+'s after the horn');
    g.update(.1);
    assert.equal(bridgeState(s).owner,1);
  });
}

test('A full mixed ground wave clears its own keep and tower before the last file crosses',()=>{
  const g=match(),s=g.state,l=s.muster.leaders[0];
  l.keep=3;l.gold=s.gold=50000;
  const ids=['footman','knight','spearman','ballista','priest'];
  assert.equal(CAPACITY,100);
  for(let slot=0;slot<CAPACITY;slot++)recruit(g,0,slot,ids[slot%ids.length]);
  g.update(35);
  const buildings=s.structures.filter(b=>b.team==='player');
  assert.equal(s.units.length,100);
  assert.ok(s.units.every(u=>u.x<buildings[0].x));
  let clearance=Infinity;
  for(let tick=0;tick<230;tick++){
    g.update(.1);
    for(const u of s.units){
      for(const b of buildings){
        clearance=Math.min(clearance,Math.hypot(u.x-b.x,u.z-b.z)-bodyRadius(u)-bodyRadius(b));
      }
      if(Math.abs(u.x)<FIELD.bridgeX)assert.ok(Math.abs(u.z)+bodyRadius(u)<=FIELD.bridgeZ+.001);
    }
  }
  assert.ok(clearance>=-.015,'Building clearance fell to '+clearance+'m');
  assert.equal(s.units.length,100);
  assert.ok(s.units.every(u=>u.x>0&&u.crossed),'All 100 troops should reach the far half within 23s');
});

test('A midline claim persists off the bridge and through a contested save until the claimant dies',()=>{
  const g=match(),s=g.state;
  recruit(g,0,49);recruit(g,3,59);
  g.update(35);
  const west=s.units.find(u=>u.team==='player'),east=s.units.find(u=>u.team==='enemy');
  west.x=-4;east.x=18;
  g.update(.1);
  assert.equal(bridgeState(s).owner,0,'The near bank alone grants no income');
  west.x=.5;
  g.update(.1);
  assert.equal(west.crossed,true);
  assert.equal(bridgeState(s).owner,1);
  assert.equal(earnings(s,0),55);
  west.x=18;east.x=-18;
  g.update(.1);
  assert.equal(east.crossed,true);
  assert.deepEqual(bridgeState(s),{owner:1,pressure:0,contested:true});
  // Even after both survivors retreat to their own banks, the claim remains.
  west.x=-18;east.x=18;
  g.update(.1);
  const saved=g.serialize(),copy=resume(saved);
  assert.equal(copy.serialize(),saved);
  for(const game of [g,copy]){
    const state=game.state;
    assert.deepEqual(bridgeState(state),{owner:1,pressure:0,contested:true});
    state.units.find(u=>u.team==='player').hp=0;
    game.update(.1);
    assert.deepEqual(bridgeState(state),{owner:-1,pressure:0,contested:false});
    assert.equal(earnings(state,0),50);
    assert.equal(earnings(state,3),55);
  }
  assert.equal(copy.serialize(),g.serialize());
});
