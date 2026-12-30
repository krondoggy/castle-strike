import test from 'node:test';
import assert from 'node:assert/strict';
import {BattleMotion} from '../src/render-motion.js';
import {animateUnit,createUnitModel} from '../src/unit-models.js';
import {duelPose,duelShot} from '../skirmish/duel-motion.js';
import {createDuel,duelOrder,stepDuel} from '../skirmish/duel-combat.js';
import {fighterKit} from '../skirmish/evolution.js';
import {peek} from '../skirmish/duel-forecast.js';

const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function lane(){
  const ally={id:'u5',unitId:'footman',team:'player',action:'walk',x:0,z:0,hp:400,maxHp:400,
    heading:0,attacks:0,speed:3,range:1.6};
  const s={time:0,version:3,status:'playing',units:[ally],effects:[]};
  const motion=new BattleMotion();
  const draw=(tick,t=1)=>{
    s.time=tick/10;s.accumulator=t*.1;
    return motion.sample(s,s.units).units;
  };
  draw(0);
  return {ally,s,draw};
}
test('A turn carries momentum, lands at the new position, and settles the same way at 30, 60 and 120 Hz',()=>{
  const headings=[];
  for(const fps of [30,60,120]){
    const {ally,draw}=lane();
    ally.z=.3;draw(1);
    ally.x=.21;ally.z=.51;ally.heading=Math.PI/4;
    const n=fps/10;
    let u;
    for(let j=1;j<=n;j++){
      u=draw(2,j/n)[0];
      if(j===1)assert.ok(u.x<.21/n&&u.z>.3+.21/n);
    }
    near(u.x,.21);near(u.z,.51);
    assert.ok(u.heading>.6&&u.heading<Math.PI/4);
    headings.push(u.heading);
    ally.action='attack';ally.x=.4;
    const mid=draw(3,.5)[0];u=draw(3)[0];
    assert.ok(u.x-mid.x<mid.x-.21,'final step brakes before the hit');
    near(u.x,.4);near(u.motion.travel,mid.motion.travel+u.motion.distance);
    const total=u.motion.travel;
    ally.x=52;u=draw(4)[0];near(u.motion.travel,total);
  }
  near(headings[0],headings[1]);near(headings[0],headings[2]);
});

test('Different windups keep their attack number through release, then the formation stays ready during cooldown',()=>{
  const {s,ally,draw}=lane();
  const foe={...ally,id:'u6',team:'enemy',z:1.1};
  s.units.push(foe);
  for(const u of s.units){
    u.targetId=u===foe?ally.id:foe.id;u.action='attack';
    u.attackPose={startedAt:0,releaseAt:.3,recoveryAt:.7,kind:'melee'};
  }
  const [a,b]=draw(1);
  assert.notEqual(a.motion.attack,b.motion.attack);
  assert.equal(a.motion.attackIndex,1);
  assert.ok(a.motion.tight>.99);
  draw(2);
  ally.attacks=foe.attacks=1;
  s.effects.push({id:'blow',sourceId:ally.id,targetId:foe.id,phase:'impact',startedAt:.3,maxLife:.22});
  for(const u of draw(3)){
    near(u.motion.attack,.44);
    assert.equal(u.motion.attackIndex,1);
  }
  draw(4);draw(5);draw(6);
  ally.attackPose=null;
  const waiting=draw(7)[0];
  assert.equal(waiting.motion.attack,Infinity);assert.ok(waiting.motion.ready>.95);
  ally.attackPose={startedAt:.7,releaseAt:1,recoveryAt:1.4};
  assert.equal(draw(8)[0].motion.attackIndex,2);
  draw(9);ally.attacks++;
  const second=draw(10)[0].motion;
  near(second.attack,.44);assert.equal(second.attackIndex,2);
  ally.attackPose=null;ally.action='walk';
  for(let i=11;i<=19;i++)draw(i);
  assert.ok(draw(20)[0].motion.ready<.05);
});

test('A casualty keeps the direction of the lethal strike after its attacker moves away',()=>{
  for(const sign of [-1,1]){
    const {s,ally,draw}=lane();
    const foe={...ally,id:'u8',team:'enemy',x:sign*1.3};
    s.units.push(foe);draw(1);
    s.units=[foe];
    s.effects.push({id:'blow',phase:'impact',semanticKind:'melee',startedAt:.2,maxLife:.22,sourceId:foe.id,targetId:ally.id});
    const dead=draw(2).find(u=>u.id===ally.id);
    assert.equal(dead.motion.fall.side,sign);
    foe.x*=-1;
    draw(5);
    const later=draw(8).find(u=>u.id===ally.id);
    assert.equal(later.motion.fall.side,sign);
    const root=createUnitModel('footman');
    animateUnit(root,later,.5);
    assert.ok(root.rotation.z*sign>.5);
  }
});

function arena(){
  const d=createDuel({wave:20,muster:{teamSize:1,evolution:true,laneTraining:true,duelPacing:true,swordplay:true,
    leaders:[{faction:'alliance',heroChoice:'paladin'},null,null,{faction:'horde',heroChoice:'blademaster'}]}});
  d.tick=d.start;
  const actors=new Map(),[me,foe]=d.fighters;
  const sample=(f,alpha=0,dt=1/60)=>duelPose(actors,d,f,peek(d,[0,3]),alpha,dt,.75);
  return {d,me,foe,sample};
}
test('A duelist covers equal distance every display frame at 30, 60 and 120 Hz, without changing the duel',()=>{
  for(const fps of [30,60,120]){
    const {d,me,sample}=arena(),step=fighterKit(me).speed,n=fps/10;
    assert.ok(duelOrder(d,0,{type:'duel',action:'move',x:4,z:0}).ok);
    sample(me,0);
    for(let i=0;i<5;i++){
      for(let j=1;j<=n;j++){
        const before=JSON.stringify(d);
        near(sample(me,j/n,1/fps).motion.distance,step/n/.75);
        assert.equal(JSON.stringify(d),before,'render does not modify orders or combat');
      }
      stepDuel(d,[0,3]);
      near(sample(me,0,0).x,me.x);
    }
  }
});
test('An order in the middle of a step moves the hero on the next frame, and a dash glides instead of jumping',()=>{
  const {d,me,sample}=arena(),dt=1/60;
  sample(me,.4,dt);
  const start=sample(me,.5,dt).x;
  assert.ok(duelOrder(d,0,{type:'duel',action:'move',x:4,z:0}).ok);
  let x=sample(me,.6,dt).x;
  assert.ok(x>start,'moves at once');
  assert.ok(x-start<.1,'without a jump');
  const from=me.x;
  assert.ok(duelOrder(d,0,{type:'duel',action:'dash',x:4,z:0}).ok);
  assert.ok(me.x-from>3);
  for(let i=0;i<20;i++){
    const p=sample(me,.7,dt);
    assert.ok(p.x>=x-1e-9&&p.x-x<1.2);
    if(i===0){assert.ok(p.x<me.x-2);assert.equal(p.motion.distance,0);}
    x=p.x;
  }
  assert.ok(Math.abs(x-me.x)<.1);
});
test('A duel swing raises the weapon through the whole windup, meets the hit at contact and alternates sides',()=>{
  const {d,me,foe,sample}=arena();
  me.x=-.9;foe.x=.9;
  sample(me);sample(foe);
  const hp=foe.hp;
  stepDuel(d,[0,3]);
  assert.ok(me.swing&&foe.hp===hp);
  let raised=-1;
  while(me.swing){
    const {attack,attackIndex}=sample(me,.5).motion;
    assert.ok(attack>raised&&attack<.44);assert.equal(attackIndex,1);
    raised=attack;
    stepDuel(d,[0,3]);
  }
  assert.ok(foe.hp<hp);
  const p=sample(me);
  near(p.motion.attack,.44);assert.equal(p.motion.attackIndex,1);
  assert.ok(sample(foe).motion.impact.front>.9);
  while(!me.swing){stepDuel(d,[0,3]);sample(me);}
  assert.equal(sample(me,.35).motion.attackIndex,2);
});
test('Duel shots start at the caster, trail behind the flight and stop at the hero they hit',()=>{
  const {d,me,foe}=arena();
  foe.x=-4;foe.cd.basic=me.cd.basic=30;
  assert.ok(duelOrder(d,0,{type:'duel',action:'q',x:2,z:0}).ok);
  const shot=d.shots[0],start=me.x;
  assert.deepEqual(duelShot(shot,me,0),{x:start,z:0,trail:0});
  assert.equal(duelShot({...shot,wait:1},me,.5),null);
  const half=duelShot(shot,me,.5,peek(d,[0,3]));
  near(half.x,start+shot.vx/2);near(half.trail,shot.vx/2);
  let next;
  while((next=peek(d,[0,3])).shots.length)stepDuel(d,[0,3]);
  assert.ok(next.fighters[1].hp<foe.hp);
  assert.ok(duelShot(d.shots[0],me,1,next).x<=foe.x);
});
test('A corrected path from a remote rival is glided, never jumped',()=>{
  const {d,me}=arena(),actors=new Map(),dt=1/60;
  const draw=()=>duelPose(actors,d,me,null,0,dt,1);
  let x=draw().x;
  me.x+=.8;d.tick++;
  for(let i=0;i<30;i++){
    const p=draw();
    assert.ok(p.x>=x&&p.x-x<.25&&p.x<=me.x);x=p.x;
  }
  assert.ok(me.x-x<.01);
});
