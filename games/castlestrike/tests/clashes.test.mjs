import assert from 'node:assert/strict';
import test from 'node:test';
import { teams } from '../skirmish/lineup.js';
import { battleCue,drainBattleCues } from '../skirmish/battle-cues.js';
import { perspective,takeBattleCues } from '../skirmish/perspective.js';
import { standardBearers } from '../skirmish/standards.js';
import { Contacts } from '../skirmish/contacts.js';
import { Clashes,siegePoint } from '../skirmish/clashes.js';

const troop=(id,unitId,x=0,commander=0)=>({
  id,unitId,x,z:0,commander,hp:100,team:commander<3?'player':'enemy',
});
const frame=(units,time,effects=[])=>({units,time,effects,structures:[]});
const dummy=()=>({contacts:new Contacts(),lastState:{},reducedMotion:false});
const strike={id:'fx',phase:'impact',semanticKind:'melee',unitId:'blademaster',
  sourceId:'a',targetId:'b',x:1,z:0,tx:1,tz:0};

test('Every contingent carries one standard and passes it on when its bearer falls',()=>{
  const held=[];
  const front=['footman','ghoul','crag','grunt','oak','vigil'].map((u,i)=>troop('u'+i,u,0,i));
  const rear=front.map(u=>({...u,id:u.id+'-rear',x:u.commander>=3?7:-7}));
  const other=[troop('preview','footman',-20),troop('siege','ballista',-16),troop('air','gryphon',-14),troop('summon','ghoul',-13)];
  other[0].rosterId='plan';other[3].summonedBy='caster';
  const army=front.concat(rear,other);
  assert.deepEqual(standardBearers(army,held),rear);
  front[0].x=-10;
  assert.equal(standardBearers(army,held)[0],rear[0]);
  rear[0].hp=0;
  assert.equal(standardBearers(army,held)[0],front[0]);
  assert.equal(standardBearers([],held).filter(Boolean).length,0);
});

test('Ultimate and military cues snapshot actual participants and mirror for an east captain',()=>{
  const g=teams({frontier:true}),s=g.state,copy=g.serialize();
  const source=troop('s','tor',3,3),target=troop('t','archer',-4);
  const east=perspective(s,3);
  battleCue(s,'ultimate',source,[target]);
  target.x=47;
  const [seen]=takeBattleCues(east);
  assert.equal(seen.source.x,-3);
  assert.equal(seen.source.team,'player');
  assert.equal(seen.targets[0].x,4);
  assert.equal(seen.targets[0].team,'enemy');
  assert.deepEqual(takeBattleCues(east),[]);
  assert.equal(copy,g.serialize());
  battleCue(s,'ultimate',source,[target]);
  for(let j=0;j<150;j++)battleCue(s,'bloom',source,[target]);
  const list=drainBattleCues(s);
  assert.equal(list.length,96);
  assert.equal(list[0].id,'ultimate');
  const west=perspective(s,0,true);
  battleCue(s,'tempest',source,[target]);
  assert.equal(takeBattleCues(west)[0].source.x,3);
});

test('A heavy finishing blow launches the appearance toward its landing without moving the actor',()=>{
  const hitter=troop('a','blademaster'),victim=troop('b','footman',1,3),field=dummy();
  const clashes=new Clashes(),f=frame([hitter,victim],.1,[strike]);
  const {hits}=field.contacts.read(f,.1,[{kind:'death',time:.1,sourceId:'b',unitId:'footman',team:'enemy',x:1,z:0}]);
  const death=hits.find(e=>e.kind==='death');
  assert.ok(death.powerful&&death.melee);
  clashes.advance(field,f,hits);
  const middle=frame([hitter,victim],.34);
  clashes.advance(field,middle,[]);
  assert.ok(middle.units[1].motion.lift>0);
  assert.ok(middle.units[1].x>1&&middle.units[1].x<death.landing.x);
  const landed=frame([hitter,victim],.63);
  clashes.advance(field,landed,[]);
  assert.equal(landed.units[1].x,death.landing.x);
  assert.equal(landed.units[1].motion.lift,0);
  assert.equal(victim.x,1);
  field.reducedMotion=true;
  clashes.advance(field,f,hits);
  assert.equal(clashes.impulses.size,0);
});

test('Bloodrage starts on the second attack and draws once per attack on repeat frames',()=>{
  const field=dummy(),hitter={...troop('a','blademaster'),tradition:'rage',attacks:1};
  const victim=troop('b','footman',1,3),f=frame([hitter,victim],.1,[strike]);
  field.contacts.read(f,.1,[]);assert.equal(field.contacts.rage.length,0);
  hitter.attacks=2;f.effects=[{...strike,id:'fx2'}];
  field.contacts.read(f,.2,[]);assert.equal(field.contacts.rage.length,1);
  field.contacts.read(f,.21,[]);assert.equal(field.contacts.rage.length,0);
  f.effects=[{...strike,id:'fx3',phase:'release',semanticKind:'arrow'}];
  field.contacts.read(f,.3,[]);assert.equal(field.contacts.rage.length,1);
});

test('Siege flames follow the stone through launch, apex and landing on uneven ground',()=>{
  const field={project:(x,z,y)=>({x,z,y}),groundHeight:x=>x*.1};
  const effect={x:0,z:5,tx:10,tz:3};
  assert.deepEqual(siegePoint(field,effect,0),{x:0,z:5,y:1.5});
  assert.deepEqual(siegePoint(field,effect,.5),{x:5,z:4,y:6});
  assert.deepEqual(siegePoint(field,effect,1),{x:10,z:3,y:2.5});
});
