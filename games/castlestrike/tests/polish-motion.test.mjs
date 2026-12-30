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

test('A fighter in a melee raises the weapon before the cooldown ends, and lowers it if the target falls',()=>{
  const run=cancel=>{
    const u={id:'u1',unitId:'footman',team:'player',action:'attack',x:0,z:0,hp:90,maxHp:90,heading:0,attacks:1,speed:2,range:1.6,
      nextAttackAt:1.2,attackPose:{startedAt:0,releaseAt:.3,recoveryAt:.9}};
    const s={time:0,version:3,status:'playing',units:[u],effects:[]},motion=new BattleMotion(),seen=[];
    for(let tick=0;tick<17;tick++){
      s.time=tick/10;
      if(tick===3)u.attacks=2;
      if(tick===9)u.attackPose=null;
      if(tick===12){
        if(cancel)Object.assign(u,{action:'walk',nextAttackAt:2});
        else Object.assign(u,{nextAttackAt:2.4,attackPose:{startedAt:1.2,releaseAt:1.5,recoveryAt:2.1}});
      }
      if(tick===15&&!cancel)u.attacks=3;
      for(let i=0;i<6;i++){
        s.accumulator=i/60;
        const before=JSON.stringify(s),{units:[v],time}=motion.sample(s,s.units,1/60);
        assert.equal(JSON.stringify(s),before);
        seen.push({time,at:v.motion.attack,index:v.motion.attackIndex});
      }
    }
    return seen;
  };
  const swing=run(false).filter(f=>f.time>.95&&f.time<1.5);
  const early=swing.filter(f=>f.time<1.19&&f.at<.44);
  assert.ok(early.length>3,'the arm rises before the blow is committed');
  assert.ok(early.every(f=>f.index===3),'it is already the next blow');
  const rise=swing.filter(f=>f.at<1);
  assert.ok(rise.every((f,i)=>!i||f.at>=rise[i-1].at-1e-9&&f.at-rise[i-1].at<.05),'one continuous windup');
  const hit=run(false).filter(f=>f.time>1.4&&f.time<1.6);
  assert.ok(hit.every(f=>f.time<1.5-1e-6?f.at<.44:f.at>=.44-1e-6),'contact stays on its own tick');
  const lowered=run(true).filter(f=>f.time>1.2);
  assert.ok(lowered.every(f=>f.at<.3||f.at===Infinity));
  assert.equal(lowered.at(-1).at,Infinity);
});

test('The body drops into a blow and stays low for a beat before it recovers',()=>{
  for(const id of ['footman','grunt','tauren','headhunter']){
    const y=attack=>at(pose(id,attack).head).y;
    assert.ok(y(.44)<y(.02)-.1,id+' commits its weight');
    assert.ok(y(.55)<y(.02)-.1,id+' holds the follow-through');
  }
});

test('Every fallen troop lies down low on the ground before it fades',()=>{
  for(const id of ['footman','grunt','tauren','knight','archer','ghoul','mage','gryphon','cryptfiend','golem']){
    const root=createUnitModel(id),top=death=>{
      animateUnit(root,{motion:{delta:0,walk:0,speed:2,attack:Infinity,hit:0,spawn:1,ready:0,death,fall:{front:1,side:0}}},.3);
      root.updateMatrixWorld(true);
      return Math.max(...root.userData.joints.map(j=>j.matrixWorld.elements[13]));
    };
    const stand=top(0),down=top(.7);
    assert.ok(down<stand*.8,id+' '+stand+' to '+down);
    assert.ok(Math.abs(top(.65)-down)<.05,id+' lies still');
  }
});

test('Hired throwers loose the weapon they carry, and only the pointed one sticks',()=>{
  for(const [id,missile,spins] of [['hatchet','axe',true],['hurler','boulder',true],['slayer','javelin',false]]){
    const e={type:'arrow',semanticKind:'arrow',phase:'release',unitId:id,team:'player',x:0,z:0,tx:8,tz:0,targetY:1.5,life:.2,maxLife:.4};
    const shot=createCombatEffect(e);
    assert.equal(shot.userData.missile,missile);
    updateCombatEffect(shot,e,0,false);
    assert.equal(shot.children[0].rotation.x!==0,spins,id);
    disposeCombatEffect(shot);
  }
});
