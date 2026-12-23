import test from 'node:test';
import assert from 'node:assert/strict';
import { UNIT_MAP } from '../src/data.js';
import { buildTacticalContext, chooseTacticalTarget, moveTactically, resolveBodies, getAttackReach } from '../src/tactics.js';
import { FIELD } from '../skirmish/board.js';
import { planMarch } from '../skirmish/march.js';
import { routeFlanks } from '../skirmish/objectives.js';

function fighter(unitId,id,team,x,z,tactic){
  const d=UNIT_MAP[unitId];
  return {id,unitId,team,x,z,rankZ:z,range:d.range,hp:d.hp,maxHp:d.hp,speed:d.speed,tactic,
    slot:45,commander:team==='player'?0:3,age:2,formed:true};
}
const friend=(id,x,z,tactic)=>fighter(id,'ally','player',x,z,tactic);
const enemy=(id,x,z)=>fighter(id,'foe','enemy',x,z);
const scene=(units,structures=[])=>({time:0,units,structures});
function aim(state,unit){
  const ctx=buildTacticalContext(state,90,FIELD);
  const target=chooseTacticalTarget(unit,[...state.units,...state.structures],ctx);
  return {target,ctx};
}

test('Hold intercepts the raider threatening the archers, while escort specifically guards the siege crew',()=>{
  for(const tactic of ['hold','escort']){
    const guard=fighter('footman','guard','player',0,0,tactic);
    const bait=enemy('grunt',4,0), intruder=fighter('knight','rider','enemy',-1,4);
    const ally=friend(tactic==='hold'?'archer':'priest',-3,4);
    intruder.targetId=ally.id;
    const state=scene([guard,ally,bait,intruder]);
    assert.equal(aim(state,guard).target,intruder);
    ally.hp=0;
    state.time+=1;
    assert.equal(aim(state,guard).target,bait,'return to normal targeting after the ally dies');
  }
  const guard=fighter('footman','guard','player',0,0,'escort'), archers=friend('archer',-3,4);
  const bait=enemy('grunt',4,0), intruder=fighter('knight','rider','enemy',-1,4);
  const state=scene([guard,archers,bait,intruder]);
  assert.equal(aim(state,guard).target,bait,'escort does not attach to archers');
});

test('Melee escort stays in front of a firing engine, then advances if the engine loses range',()=>{
  for(const sign of [-1,1]){
    const side=sign>0?'player':'enemy',other=sign>0?'enemy':'player';
    const u=fighter('footman','guard',side,3.2*sign,0,'escort');
    const artillery=fighter('ballista','crew',side,0,0), foe=fighter('grunt','enemy',other,8*sign,0);
    const state=scene([u,artillery,foe]);
    let {ctx,target}=aim(state,u);
    assert.equal(moveTactically(u,target,ctx,.1).distanceMoved,0);
    foe.x=19*sign;
    state.time+=1;
    ({ctx,target}=aim(state,u));
    assert.ok(moveTactically(u,target,ctx,.1).distanceMoved>0);
    assert.ok(u.x*sign>3.2);
  }
});

test('Aggressive picks a nearby wounded unit, accounting for shields and sight limits',()=>{
  const striker=friend('archer',0,0,'aggressive');
  const fresh=enemy('grunt',4,0), wounded=fighter('grunt','wounded','enemy',9,0);
  wounded.hp=50;
  const state=scene([striker,fresh,wounded]);
  assert.equal(aim(state,striker).target,wounded);
  state.time+=1;wounded.shield=400;
  assert.equal(aim(state,striker).target,fresh);
  state.time+=1;wounded.shield=0;wounded.x=22;
  assert.equal(aim(state,striker).target,fresh);
});

test('Siege target reservations use the same damage clock as the shot in flight',()=>{
  const gate={id:'g',kind:'gate',team:'enemy',x:7,z:0,hp:400};
  const s=scene([], [gate]);
  s.time=650;
  s.projectiles=[{unitId:'ballista',targetId:gate.id,damage:100,attackType:'siege'}];
  assert.equal(buildTacticalContext(s,90,FIELD,700).reservations.get(gate.id),320);
  assert.equal(buildTacticalContext(s,90,FIELD).reservations.get(gate.id),640);
});

test('Siege focus attacks the nearest exposed wall first and cannot shoot through an intact gate',()=>{
  const archer=friend('archer',0,0,'siege'), soldier=enemy('grunt',4,0);
  const gate={id:'g',kind:'gate',team:'enemy',x:7,z:0,hp:900};
  const tower={...gate,id:'t',kind:'tower',x:8,hp:1};
  const state=scene([archer,soldier],[tower,gate]);
  assert.equal(aim(state,archer).target,gate);
  gate.hp=0;
  assert.equal(aim(state,archer).target,tower);
  tower.x=40;state.time=1;
  assert.equal(aim(state,archer).target,soldier);
});

test('A flanking recruit swings around the blocking file to engage the enemy backline from either side',()=>{
  for(const side of [-1,1]){
    const u=friend('footman',-10,side,'flank'), screen=enemy('grunt',-4,side);
    const prey=fighter('archer','prey','enemy',2,side);
    const state=scene([u,screen,prey]);
    let wide=0;
    for(let i=0;i<100;i++){
      const {ctx,target}=aim(state,u);
      assert.equal(target,prey);
      planMarch(ctx,new Map([[u.id,target]]));
      moveTactically(u,target,ctx,.1);
      resolveBodies(state.units,.1,ctx);
      wide=Math.max(wide,u.z*side);
      assert.ok(Math.abs(u.z)<FIELD.bridgeZ);
      assert.ok(Math.hypot(u.x-screen.x,u.z-screen.z)>.89);
      state.time+=.1;
    }
    assert.ok(wide>4);
    assert.ok(Math.hypot(u.x-prey.x,u.z-prey.z)<=getAttackReach(u,prey));
  }
});

test('Objective routing takes priority over a flank order, and formation holds on a clear road',()=>{
  const u=friend('footman',-9,-6,'flank'), prey=enemy('archer',2,-6);
  const state=scene([u,prey]);
  const {ctx,target}=aim(state,u),targets=new Map([[u.id,target]]);
  planMarch(ctx,targets);
  assert.ok(!ctx.march.has(u.id));
  routeFlanks(ctx,targets,{phase:'active',side:'north',x:0,z:-8,radius:4});
  assert.ok(ctx.march.has(u.id));
  const goal=ctx.march.get(u.id);
  moveTactically(u,target,ctx,.1);
  assert.ok(Math.abs((u.z+6)*(goal.x+9)-(u.x+9)*(goal.z+6))<1e-8);
  u.x=-45;state.time+=1;
  const tower={id:'g',kind:'tower',team:'enemy',x:20,z:0,hp:900};
  state.structures.push(tower);
  const next=aim(state,u);
  planMarch(next.ctx,new Map([[u.id,next.target]]));
  assert.ok(next.ctx.march.has(u.id));
});
