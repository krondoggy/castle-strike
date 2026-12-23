import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../skirmish/armies.js';
import { createDuel, duelOrder, mirrorDuel, stepDuel, validateDuel } from '../skirmish/duel-combat.js';
import { GUARD, GUARD_TICKS, RIPOSTE_POWER, WINDUP, recoveryOf } from '../skirmish/duel-skills.js';
import { fighterKit } from '../skirmish/evolution.js';

const seats=[0,1,2,3,4,5];
function arena({west='sera',east='cassian',teamSize=1,difficulty='normal',swordplay=true}={}){
  const leaders=[west,'faelan','cael',east,'sera','linnet'].map(heroChoice=>({heroChoice,faction:CARDS[heroChoice].faction,heroMarches:3}));
  const s={wave:30,difficulty,muster:{teamSize,leaders,evolution:true,laneTraining:true,duelPacing:true,...(swordplay?{swordplay}:{})}};
  const d=createDuel(s),a=d.fighters[0],b=d.fighters[teamSize];
  return {s,d,a,b};
}
const run=(d,n=1,humans=seats)=>{for(let i=0;i<n;i++)if(stepDuel(d,humans))break;};
const act=(d,action,to,seat=0)=>duelOrder(d,seat,{type:'duel',action,...(to?{x:to.x,z:to.z}:{})});
// Stand the pair face to face, with only b ready to swing.
function clash(options,gap=2){
  const v=arena(options);
  run(v.d,v.d.start);
  Object.assign(v.a,{x:-gap/2,z:0});Object.assign(v.b,{x:gap/2,z:0});
  v.a.cd.basic=fighterKit(v.a).interval;v.b.cd.basic=0;v.a.swing=v.b.swing=null;
  return v;
}
const kinds=d=>d.effects.map(e=>e.kind);

test('Solo duels use a close ring and team duels the wide bridge. Older rules keep neither guard nor windup',()=>{
  assert.equal(arena().d.version,4);
  assert.deepEqual(arena().d.fighters.map(f=>f.x),[-8,8]);
  assert.equal(arena({teamSize:2}).d.version,5);
  assert.deepEqual(arena({teamSize:2}).d.fighters.map(f=>f.x),[-16,-16,16,16]);
  const {d,s}=arena({swordplay:false});
  assert.equal(d.version,3);
  assert.equal(d.fighters[0].swing,undefined);
  run(d,d.start);
  assert.equal(act(d,'guard').ok,false);
  assert.ok(validateDuel(d,s));
  assert.equal(validateDuel(arena().d,s),false);
});

test('A basic attack lands after its windup and misses a target that has stepped away',()=>{
  const {d,a,b,s}=clash(),hp=a.hp;
  run(d);
  assert.equal(b.swing.left,WINDUP);
  assert.ok(validateDuel(JSON.parse(JSON.stringify(d)),s));
  assert.deepEqual(mirrorDuel(mirrorDuel(d)),d);
  run(d,WINDUP-1);
  assert.equal(a.hp,hp);
  run(d);
  assert.equal(hp-a.hp,fighterKit(b).attackDamage);
  const away=clash();
  run(away.d);
  away.a.x=-6;
  run(away.d,WINDUP);
  assert.equal(away.a.hp,away.a.maxHp);
  assert.ok(kinds(away.d).includes('miss'));
  assert.ok(away.b.cd.basic>0,'A miss still costs the attack');
});

test('A timed parry negates the blow, staggers the attacker and powers an immediate riposte',()=>{
  const {d,a,b,s}=clash();
  run(d,2);
  assert.ok(act(d,'guard').ok);
  assert.equal(act(d,'guard').ok,false,'Parry has its own recharge');
  assert.equal(a.cd.guard,GUARD.cooldown);
  run(d,WINDUP-1);
  assert.equal(a.hp,a.maxHp);
  assert.ok(b.stun>0&&a.riposte>0);
  assert.ok(kinds(d).includes('parry'));
  assert.ok(validateDuel(d,s));
  const hp=b.hp,kit=fighterKit(a);
  run(d,4);
  // Sera deals extra damage to an isolated enemy.
  assert.equal(hp-b.hp,Math.round((kit.attackDamage+kit.trait.duel)*RIPOSTE_POWER));
  assert.equal(a.riposte,0);
});

test('An early guard runs out before the blow lands',()=>{
  const {d,a,b}=clash();
  b.cd.basic=GUARD_TICKS;
  assert.ok(act(d,'guard').ok);
  run(d,GUARD_TICKS+WINDUP);
  assert.ok(a.hp<a.maxHp);
  assert.equal(b.stun,0);
});

test('A guard stops projectile spells, while ground spells and ultimates break through',()=>{
  for(const [east,action,blocked] of [['aurelia','q',true],['aurelia','e',false],['fenrik','r',false]]){
    const {d,a,b}=clash({east},6);
    b.cd.basic=100;b.cd.r=0;
    assert.ok(act(d,action,a,3).ok);
    for(let i=0;i<12;i++){a.guard=3;run(d);}
    assert.equal(a.hp===a.maxHp,blocked,east+' '+action);
    assert.equal(b.stun,0,'A distant caster is not staggered');
  }
});

test('A dash evades a blow and passes through a shot',()=>{
  const {d,a}=clash();
  run(d,WINDUP);
  assert.ok(act(d,'dash',{x:-1,z:.3}).ok);
  a.x=-1;a.z=0;
  run(d);
  assert.equal(a.hp,a.maxHp);
  const far=clash({east:'aurelia'},4);
  far.b.cd.basic=100;
  assert.ok(act(far.d,'q',far.a,3).ok);
  run(far.d,1);
  far.a.evade=3;
  run(far.d,3);
  assert.equal(far.a.hp,far.a.maxHp);
  run(far.d,10);
  assert.equal(far.a.hp,far.a.maxHp,'The same shot cannot hit after the dash');
});

test('Raising the guard gives up a swing, and a spell follows the last one after the short recovery',()=>{
  const {d,a,b}=clash();
  a.cd.basic=0;
  run(d);
  assert.ok(a.swing);
  assert.ok(act(d,'guard').ok);
  assert.equal(a.swing,null);
  a.guard=0;
  assert.ok(act(d,'q',b).ok);
  assert.equal(act(d,'e',b).ok,false);
  a.stun=0;
  for(let i=0;i<recoveryOf(a);i++){a.stun=0;run(d);}
  a.stun=0;
  assert.ok(act(d,'e',b).ok);
});

test('Harder bots parry more often, and none of them parries everything',()=>{
  const rate={};
  for(const difficulty of ['easy','normal','hard']){
    let blows=0,parries=0;
    for(let n=0;n<240;n++){
      const {d,a,b}=clash({difficulty});
      a.cd.basic=n%9;b.cd.basic=100;d.serial=n*3;
      for(const k of ['q','w','e','r','dash'])b.cd[k]=100;
      for(let i=0;i<9+WINDUP+2;i++){
        run(d,1,[0]);
        const made=d.effects.filter(e=>e.life===e.maxLife);
        parries+=made.filter(e=>e.kind==='parry').length;
        blows+=made.filter(e=>e.kind==='strike'&&e.seat===0).length;
      }
    }
    rate[difficulty]=parries/(parries+blows);
  }
  assert.ok(rate.easy<.15&&rate.normal>.15&&rate.normal<.45&&rate.hard>rate.normal+.1&&rate.hard<.75,JSON.stringify(rate));
});

test('Broken saves of a stance duel are refused',()=>{
  const {d,s}=clash();
  run(d);
  assert.ok(validateDuel(d,s));
  for(const edit of [
    f=>f.swing.left=0,f=>f.swing.seat=3,f=>f.swing.from=9,f=>delete f.swing,f=>f.guard=GUARD_TICKS+1,
    f=>f.riposte=-1,f=>f.cd.guard=GUARD.cooldown+1,f=>delete f.cd.guard,f=>delete f.stance,f=>f.evade=99,
  ]){
    const copy=structuredClone(d);edit(copy.fighters[1]);
    assert.equal(validateDuel(copy,s),false,String(edit));
  }
});
