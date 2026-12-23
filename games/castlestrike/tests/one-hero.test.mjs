import test from 'node:test';
import assert from 'node:assert/strict';
import {teams,resume,autobattle,activeSeats,WAVE} from '../skirmish/lineup.js';
import {recording,playback,validRecording} from '../skirmish/replay.js';
import {practiceBattle} from '../skirmish/formation-library.js';
import {XP_THRESHOLDS} from '../skirmish/lane-training.js';

const heroes=(s,i)=>s.units.filter(u=>u.hero&&!u.summonedBy&&u.hp>0&&u.commander===i);
function order(g,cmd,i=0){
  const r=g.command(cmd,i);
  assert.ok(r.ok,r.message);
}
function draft(options={}){
  const g=teams({frontier:true,faction:'alliance',opponentFaction:'alliance',teamSize:1,humans:[0,3],seed:70,...options});
  for(let i=0;i<5;i++)g.update(WAVE/10);
  for(const i of g.state.muster.humans)order(g,{type:'hero',id:i%3?'astrid':'cassian'},i);
  return g;
}
// Keep a hero alive, alone and harmless until its next wave marches.
function hold(s,i){
  const [u]=heroes(s,i);
  s.units=s.units.filter(t=>t.commander!==i||t===u);
  Object.assign(u,{x:i<3?-40:40,z:i<3?-12:12,formed:false,hp:90000,maxHp:90000,damage:1});
  return u;
}

test('A living hero is not joined by another. A fallen hero returns with the next march',()=>{
  const g=draft(),s=g.state,l=s.muster.leaders[0];
  g.update(WAVE/10);
  const [first]=heroes(s,0);
  assert.ok(first);
  for(let n=0;n<4;n++){
    for(const i of [0,3])hold(s,i);
    g.update(WAVE/10);
    assert.deepEqual(heroes(s,0),[first]);
    assert.equal(heroes(s,3).length,1);
    assert.deepEqual(l.lastMarch.troops,[]);
    resume(g.serialize());
  }
  first.hp=0;
  g.update(WAVE/10);
  const [next]=heroes(s,0);
  assert.equal(heroes(s,0).length,1);
  assert.notEqual(next.id,first.id);
  assert.deepEqual(l.lastMarch.troops.map(p=>p.id),['cassian']);
  const save=JSON.parse(g.serialize());
  save.units.push({...save.units.find(u=>u.id===next.id),id:'copy'});
  assert.throws(()=>resume(JSON.stringify(save)));
});

test('A living hero does not take a place in the wave from other troops',()=>{
  const g=teams({frontier:true,faction:'alliance',opponentFaction:'alliance',teamSize:1,humans:[0,3],seed:70}),s=g.state;
  order(g,{type:'recruit',id:'footman',slot:44});
  for(let i=0;i<5;i++)g.update(WAVE/10);
  for(const i of [0,3])order(g,{type:'hero',id:'cassian'},i);
  g.update(WAVE/10);
  for(const i of [0,3])hold(s,i);
  g.update(WAVE/10);
  assert.deepEqual(s.muster.leaders[0].lastMarch.troops.map(p=>p.id),['footman']);
  assert.equal(heroes(s,0).length,1);
});

test('A surviving hero gains new talents and readies its ultimate without healing or moving',()=>{
  const g=draft(),s=g.state,l=s.muster.leaders[0];
  g.update(WAVE/10);
  const u=hold(s,0);hold(s,3);
  l.heroXp=XP_THRESHOLDS[4];
  // Match the level that the hero would have reached on the road.
  Object.assign(u,{level:5,hp:u.maxHp-100});
  order(g,{type:'learn',tier:0,choice:1});
  order(g,{type:'learn',tier:2,choice:1});
  Object.assign(u,{ultimateUsed:true,attacks:5});
  g.update((WAVE-1)/10);
  // With no enemy in reach, the ready ultimate stays unused.
  s.units=[u];
  const {maxHp,hp,damage,x,id}=u;
  assert.deepEqual(u.build,[0,0,1,0,0]);
  g.update(.1);
  assert.equal(heroes(s,0)[0].id,id);
  assert.deepEqual(u.build,[1,0,1,0,0]);
  assert.equal(u.maxHp,Math.round(maxHp*1.065));
  assert.ok(Math.abs(u.maxHp-u.hp-(maxHp-hp))<5);
  assert.equal(u.damage,damage);
  assert.ok(Math.abs(u.x-x)<2);
  assert.equal(u.ultimateUsed,undefined);
  assert.equal(u.heroStage,2);
  // A second survival must not apply the same talent twice.
  const strong=u.maxHp;
  hold(s,3);g.update(WAVE/10);
  assert.equal(u.maxHp,strong);
  resume(g.serialize());
});

test('Each commander in 2v2 and 3v3 keeps a separate hero, including AI commanders',()=>{
  for(const teamSize of [2,3]){
    const g=draft({teamSize}),s=g.state;
    for(let n=0;n<2*teamSize;n++){
      g.update(WAVE/10);
      for(const i of activeSeats(s)){
        if(heroes(s,i).length)hold(s,i);
      }
    }
    for(const i of activeSeats(s))assert.equal(heroes(s,i).length,1,teamSize+'v'+teamSize+' seat '+i);
  }
  const bots=autobattle({faction:'alliance',opponentFaction:'horde',teamSize:1,seed:100,difficulty:'hard'}),s=bots.state;
  let survived=0;
  while(s.wave<16&&s.status==='playing'){
    const before=heroes(s,0)[0]?.id,wave=s.wave;
    bots.update(.1);
    for(const i of activeSeats(s))assert.ok(heroes(s,i).length<=1);
    if(s.wave>wave&&before&&heroes(s,0)[0]?.id===before)survived++;
  }
  assert.ok(survived);
});

test('Older saves and replays keep the rule they were played with',()=>{
  for(const oneHero of [true,false]){
    const g=draft({oneHero}),s=g.state;
    let most=0;
    for(let n=0;n<8;n++){g.update(WAVE/10);most=Math.max(most,heroes(s,0).length);}
    assert.equal(most>1,!oneHero);
    const tape=recording(g);
    assert.equal(tape.setup.oneHero,oneHero||undefined);
    playback(tape).advance(tape.ticks);
    assert.equal(resume(g.serialize()).state.muster.oneHero,oneHero||undefined);
    assert.equal(validRecording({...tape,setup:{...tape.setup,oneHero:'no'}}),false);
  }
});

test('Formation practice also keeps one hero per side',()=>{
  const g=practiceBattle(teams,'alliance',{version:1,name:'Hero line',faction:'alliance',troops:[{id:'cassian',slot:44,rank:1}]}),s=g.state;
  order(g,{type:'hero',id:'cassian'});
  g.update(WAVE/10);
  for(let n=0;n<3;n++){
    for(const i of [0,3])hold(s,i);
    g.update(WAVE/10);
    for(const i of [0,3])assert.equal(heroes(s,i).length,1);
    resume(g.serialize());
  }
  assert.equal(heroes(s,0)[0].heroStage,3);
});
