import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three.module.js';
import {createUnitModel,animateUnit} from '../src/unit-models.js';
import {BattleMotion,launchPoint} from '../src/render-motion.js';
import {createCombatEffect,updateCombatEffect,disposeCombatEffect} from '../src/combat-effects.js';

function pose(id,attack,more={}){
  const root=createUnitModel(id);
  root.userData.phase=0;
  animateUnit(root,{motion:{delta:0,walk:0,hit:0,death:0,spawn:1,ready:1,attack,attackIndex:1,...more}},0);
  root.updateMatrixWorld(true);
  return root.userData.limbs;
}
const at=(joint,y=0,z=0)=>new Vector3(0,y,z).applyMatrix4(joint.matrixWorld);
const shaft=joint=>at(joint,1).sub(at(joint)).normalize();

test('Spears stay level and travel along their own shaft into the target',()=>{
  for(const id of ['spearman','bryn']){
    const back=pose(id,.27).handR,hit=pose(id,.44).handR;
    for(const attack of [.27,.33,.38,.44,.5]){
      const line=shaft(pose(id,attack).handR);
      assert.ok(line.z>.97,id+' points ahead at '+attack+': '+line.toArray());
    }
    const from=at(back,1.8),to=at(hit,1.8);
    assert.ok(to.z-from.z>.8,id+' thrusts forward');
    assert.ok(Math.abs(to.y-from.y)<.35,id+' does not chop');
  }
});

test('A javelin is held point first, and its point never swings behind the thrower',()=>{
  for(const id of ['headhunter','dryad','harpoon','skadi']){
    for(let attack=.02;attack<.44;attack+=.03)
      assert.ok(shaft(pose(id,attack).handR).z>.1,id+' at '+attack.toFixed(2));
    assert.ok(shaft(pose(id,.42).handR).z>.95,id);
  }
});

test('The draw hand stays on the string and the nocked arrow clears the bow',()=>{
  for(const id of ['archer','linnet','astrid','aurelia']){
    const l=pose(id,.33);
    const string=at(l.upperString,-.851);
    assert.ok(at(l.handR).distanceTo(string)<.4,id+' hand is '+at(l.handR).distanceTo(string)+' from the string');
    assert.ok(at(l.arrow,0,.9).z>at(l.handL).z+.2,id);
  }
});

test('Shots leave the weapon, lodge briefly in a living target and never alter the simulation',()=>{
  const unit={unitId:'archer',id:'a',team:'player',x:0,z:0,hp:100,maxHp:100,attacks:0,action:'attack'};
  const foe={...unit,id:'b',unitId:'footman',team:'enemy',x:8};
  const fx={id:'f',type:'arrow',semanticKind:'arrow',phase:'release',unitId:'archer',sourceId:'a',targetId:'b',
    x:0,z:0,tx:8,tz:0,startedAt:0,life:.4,maxLife:.4};
  const s={status:'playing',version:3,time:0,accumulator:.1,units:[unit,foe],effects:[fx]};
  const motion=new BattleMotion(),before=JSON.stringify(fx);
  const first=motion.sample(s,s.units).effects[0];
  assert.ok(first.x>1&&first.sourceY>1.6);
  s.effects=[];s.time=.3;motion.sample(s,s.units);s.time=.5;
  const stuck=motion.sample(s,s.units).effects[0];
  assert.ok(stuck.stuck>=0&&stuck.stuck<1);
  const arrow=createCombatEffect(stuck);
  updateCombatEffect(arrow,stuck,0,false,()=>0);
  assert.ok(Math.abs(arrow.position.x-8)<.4);
  assert.equal(arrow.children[1].visible,false);
  disposeCombatEffect(arrow);
  s.time=.8;assert.equal(motion.sample(s,s.units).effects.length,0);
  assert.equal(JSON.stringify(fx),before);
  assert.ok(launchPoint(unit,.5,0).x<=.2+1e-9,'Point-blank shots do not start behind the target');
});
