import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from '../vendor/three.module.js';
import {createUnitModel,animateUnit,setUnitDetail} from '../src/unit-models.js';
import {BattleMotion} from '../src/render-motion.js';
import {equip} from '../skirmish/regalia.js';

const kits=['ram','trebuchet','tower','crew'];
const pose=(model,attack=Infinity)=>animateUnit(model,{motion:{
  attack,walk:0,spawn:1,hit:0,death:0,speed:0,delta:0
}},0);

test('All six workshops have four distinct models that keep moving parts when zoomed out',()=>{
  for(const id of ['ballista','demolisher','graveengine','briarshot','coil','belfry']){
    const hulls=new Set([createUnitModel(id).userData.limbs.body.geometry]);
    for(const kit of kits){
      const root=createUnitModel(id,'player',false,kit);
      const d=root.userData;
      assert.equal(d.siegeKit,kit);
      const other=createUnitModel(id,'player',false,kit);
      assert.equal(d.limbs.body.geometry,other.userData.limbs.body.geometry);
      hulls.add(d.limbs.body.geometry);
      const weapon=d.limbs.weapon;
      for(const detail of [false,true,'distant']){
        setUnitDetail(root,detail);
        equip(root,{rank:3,branch:1});
        assert.equal(d.limbs.weapon,weapon);
        pose(root);
        const {min,max}=new Box3().setFromObject(root,true);
        assert.ok(Math.abs(min.y)<.01&&max.y>2.7&&max.y<5.8);
        const rest=weapon.matrix.clone();
        pose(root,.44);
        root.updateMatrixWorld(true);
        assert.ok(!rest.equals(weapon.matrix));
        for(const joint of d.joints)assert.ok(joint.matrixWorld.elements.every(Number.isFinite));
      }
    }
    assert.equal(hulls.size,5,id);
  }
});

test('The counterweight stays plumb and the stone disappears exactly on release',()=>{
  const model=createUnitModel('ballista','enemy',false,'trebuchet');
  const {weapon,ammo,counterweight}=model.userData.limbs;
  for(const progress of [.1,.24,.43,.44,.7,.87,.98]){
    pose(model,progress);
    assert.equal(weapon.rotation.x+counterweight.rotation.x,0);
    assert.equal(ammo.visible,progress<.44||progress>.83);
    assert.ok(counterweight.rotation.x!==0);
  }
});

test('A landing drops the ramp once and the hammer strikes during a repair even between attacks',()=>{
  const motion=new BattleMotion();
  const units=['tower','crew'].map(siegeKit=>({id:siegeKit,unitId:'ballista',team:'player',siegeKit,
    action:'idle',hp:100,x:0,z:0,heading:0}));
  const state={units,time:0,version:3,status:'playing',effects:[],structures:[],accumulator:.1};
  const frame=time=>{state.time=time;return motion.sample(state,units,.1).units;};
  frame(0);
  units[0].unloaded=true;units[1].repairAt=.1;
  frame(.1);
  const [tower,crew]=frame(.48);
  assert.equal(tower.motion.attack,.44);
  const smith=createUnitModel('ballista','player',false,'crew');
  animateUnit(smith,crew,.48);
  assert.equal(smith.userData.limbs.sparks.visible,true);
  frame(.87);frame(1.3);
  for(const u of frame(1.6))assert.equal(u.motion.attack,Infinity);
  assert.equal(units[1].motion,undefined);
});
