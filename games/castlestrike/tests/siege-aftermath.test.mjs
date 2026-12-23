import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../vendor/three.module.js';
import { makeCastle, damageStage, showDamage } from '../src/castle-model.js';
import { createCombatEffect, updateCombatEffect, disposeCombatEffect } from '../src/combat-effects.js';
import { Contacts } from '../skirmish/contacts.js';
import { Aftermath } from '../skirmish/aftermath.js';
import { Scars } from '../skirmish/scars.js';

test('Damage stages keep shared stonework immutable and rematches restore every flag',()=>{
  assert.deepEqual([100,60,26,25,0].map(hp=>damageStage({hp,maxHp:100})),[0,1,1,2,3]);
  for(const small of [true,false])for(const team of ['player','enemy']){
    const fort=makeCastle(team,small),other=makeCastle(team,small),body=fort.children[0];
    const intact=body.geometry,data=fort.userData,stages=new Set();
    for(const stage of [0,1,2,3]){
      assert.ok(showDamage(fort,stage,10,true));
      assert.ok(body.geometry.attributes.position.array.every(Number.isFinite));
      assert.equal(other.children[0].geometry,intact);
      stages.add(body.geometry);
      assert.equal(data.flags.filter(f=>f.visible).length,(small?[1,0,0,0]:[3,3,2,0])[stage]);
    }
    assert.equal(stages.size,4);
    const {shell}=data.fall;
    assert.equal(shell.castShadow,false);
    assert.equal(showDamage(fort,3,10.3,true),false);
    const y=shell.position.y;
    assert.ok(y<0&&shell.rotation.z!==0);
    showDamage(fort,3,10.3,true);
    assert.equal(shell.position.y,y,'no time elapsed while paused');
    showDamage(fort,3,11,true);
    assert.equal(shell.parent,null);
    showDamage(fort,0,0,false);
    assert.equal(body.geometry,intact);
    assert.ok(data.flags.every(f=>f.visible));
    showDamage(fort,3,1,false);
    assert.equal(data.fall,undefined,'reduced motion goes straight to rubble');
    showDamage(other,3,1,true);
    assert.equal(other.userData.fall,undefined,'loading a ruin must not play its collapse again');
    assert.equal(other.children[0].geometry,body.geometry);
  }
});

test('Defenses shed a section once per threshold while the audio event owns final destruction',()=>{
  const contacts=new Contacts();
  const read=(hp,events=[])=>contacts.read({units:[],effects:[],structures:[{
    id:'east',kind:'castle',team:'enemy',hp,maxHp:100,x:95,z:0,
  }]},0,events);
  assert.deepEqual(read(100).hits,[]);
  const [front]=read(60).hits;
  assert.equal(front.kind,'breach');
  assert.ok(front.x<95&&front.z>0);
  assert.deepEqual(read(59).hits,[]);
  assert.ok(read(25).hits[0].z<0);
  assert.deepEqual(read(0,[{kind:'collapse',time:0}]).hits.map(e=>e.kind),['collapse']);
});

test('Siege shots point along the ballistic path and meet the ground at the impact time',()=>{
  const shot={phase:'release',semanticKind:'siege',unitId:'ballista',x:0,z:1,tx:12,tz:1,maxLife:1};
  const pose=createCombatEffect(shot);
  for(const p of [0,.25,.5,.75,1]){
    updateCombatEffect(pose,{...shot,life:1-p},p,false,()=>0);
    assert.equal(pose.position.x,12*p);
    assert.equal(pose.position.y,1.5+16*p*(1-p));
    const expected=new Vector3(12,16*(1-2*p),0).normalize();
    assert.ok(expected.distanceTo(pose.getWorldDirection(new Vector3()))<1e-6);
  }
  disposeCombatEffect(pose);
});

// Exercise the world-space event logic independently of a browser's canvas.
function aftermath(){
  const a=Object.create(Aftermath.prototype);
  a.scars=Object.create(Scars.prototype);
  a.clear();a.setBlood(true);
  return a;
}

test('Blast spray travels outward and disabling blood removes existing bodies without erasing siege damage',()=>{
  const contacts=new Contacts(),a=aftermath();
  const frame=(hp,effects=[])=>({units:[{id:'u1',unitId:'grunt',x:3,z:2,hp,team:'enemy'}],structures:[],effects});
  contacts.read(frame(100),0,[]);
  const fx={id:'f1',semanticKind:'siege',phase:'impact',x:3,z:4,radius:3};
  const {hits}=contacts.read(frame(55,[fx]),.1,[]);
  assert.equal(hits.find(e=>e.kind==='wound').angle,-Math.PI/2);
  for(const hit of hits)a.contact(hit,false);
  assert.ok(a.scars.list.find(m=>m.type==='spray').z<2);
  a.contact({kind:'death',x:3,z:2,angle:0,unitId:'grunt',team:'enemy',surface:'blood'},false);
  assert.ok(a.scars.list.some(m=>m.type==='fallen'&&m.model==='grunt'&&m.team==='enemy'));
  a.setBlood(false);
  assert.deepEqual(a.scars.list.map(m=>m.type),['crater']);
  assert.ok(a.particles.every(p=>!p.wet));
});

test('Camera and graphics budgets cull flying debris while preserving bounded ground marks',()=>{
  const a=aftermath();
  const field={quality:'low',width:40,viewWidth:390,viewHeight:512,center:{x:0,z:0},fallback:true};
  const hit={kind:'impact',x:75,z:0,surface:'stone'};
  a.advance(field,[hit],.1);
  assert.equal(a.particles.length,0);
  assert.equal(a.scars.list.length,1);
  field.center.x=75;
  a.advance(field,Array(400).fill(hit),.1);
  assert.equal(a.particles.length,120);
  assert.equal(a.scars.list.length,144);
  a.contact({kind:'death',x:75,z:0,angle:0,surface:'blood',team:'enemy',unitId:'grunt'},true);
  for(let i=0;i<200;i++)a.contact({kind:'wound',x:75,z:0,angle:0,surface:'blood'},true);
  assert.equal(a.scars.list.length,144);
  assert.ok(a.scars.list.some(m=>m.type==='fallen'));
  field.reducedMotion=true;
  a.advance(field,[hit],.1);
  assert.equal(a.particles.length,0);
  a.clear();
  assert.equal(a.scars.list.length,0);
});
