import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_TIERS} from '../skirmish/ai-tiers.js';
import {FACTION} from '../skirmish/armies.js';
import {commandStyle} from '../skirmish/commanders.js';
import {teams,resume} from '../skirmish/lineup.js';
import {RIVALS,encounter,challengeOptions,validChallenge,cleared,duelRecords,recordDuel,emperorFeat} from '../skirmish/campaign.js';
import {encounterBonus} from '../skirmish/mastery.js';

const memory=()=>{
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
};
function challenge(tier,house){
  const g=teams(challengeOptions('storm',tier,tier-1,house));
  g.state.muster.campaign=tier;
  return g;
}
test('All 36 named rivals field their advertised banner and doctrine after a saved march',()=>{
  const names=new Set(),keys=new Set();
  for(const tier of AI_TIERS.keys()){
    const styles=new Set();
    for(const house of FACTION){
      const rival=encounter(tier,house),g=challenge(tier,house);
      assert.ok(rival.name&&rival.lore);
      assert.equal(!!rival.trial,tier===5);
      styles.add(rival.style.id);
      names.add(rival.name);
      keys.add(rival.key);
      g.update(35);
      const loaded=resume(g.serialize());
      assert.equal(loaded.state.enemyFaction,house);
      assert.ok(validChallenge(loaded.state));
      assert.equal(loaded.state.muster.campaign,tier);
      assert.equal(loaded.state.muster.seed,rival.seed);
      assert.equal(commandStyle(loaded.state,3).id,rival.style.id);
      assert.ok(loaded.state.muster.leaders[3].lastMarch.troops.length);
      g.update(3);loaded.update(3);
      assert.equal(loaded.serialize(),g.serialize());
      g.state.muster.seed++;
      assert.throws(()=>resume(g.serialize()));
    }
    assert.equal(styles.size,4);
  }
  assert.equal(names.size,36);
  assert.equal(keys.size,36);
  assert.throws(()=>challengeOptions('storm',3,1,'grove'));
  assert.throws(()=>challengeOptions('storm',1,0,'constructor'));
});

test('Original crowns retain credit without inventing a finish time or an Emperor feat',()=>{
  const db=memory();
  db.setItem('frontier-local-crowns-v1','5');
  const book=duelRecords(db);
  assert.equal(book.top,5);
  for(const tier of AI_TIERS.keys()){
    assert.equal(cleared(book,tier),1);
    assert.deepEqual(book.entries[tier+'/'+RIVALS[tier]],{wins:1,losses:0,best:null,feat:false});
  }
  const s=challenge(0).state;
  s.status='victory';s.time=80;
  assert.equal(encounterBonus(recordDuel(s,book,db)),0);
  assert.equal(duelRecords(db).entries['0/alliance'].best,80);
});

test('Any rival unlocks the next crown. The sixth earns the sweep once and retries only improve the clock',()=>{
  const db=memory();
  let book=duelRecords(db);
  for(const [n,house] of [...FACTION].reverse().entries()){
    const g=challenge(0,house),s=g.state;
    s.status='victory';s.time=934;
    const r=recordDuel(s,book,db);
    assert.equal(encounterBonus(r),n===5?150:50);
    assert.equal(r.unlocked,n?undefined:'Knight');
    book=duelRecords(db);
    assert.equal(cleared(book,0),n+1);
    assert.equal(book.top,0);
  }
  const s=challenge(0,'grove').state;
  s.status='victory';
  for(const time of [985,870]){
    s.time=time;
    const r=recordDuel(s,book,db);
    assert.equal(encounterBonus(r),0);
    assert.equal(r.personalBest,time===870);
  }
  s.status='defeat';s.time=500;
  recordDuel(s,book,db);
  book=duelRecords(db);
  assert.equal(book.streak,0);
  assert.equal(book.bestStreak,8);
  assert.deepEqual(book.entries['0/grove'],{wins:3,losses:1,best:870,feat:false});
});

test('Emperor trials require a win and their own objective. A replay can earn a missed trial once',()=>{
  for(const f of FACTION){
    const db=memory();
    db.setItem('frontier-local-crowns-v1','4');
    const s=challenge(5,f).state,book=duelRecords(db),row=s.muster.ledger.rows[0];
    const towers=s.structures.filter(t=>t.team==='player'&&t.kind==='tower');
    const fort=s.structures.find(t=>t.team==='player'&&t.kind==='castle');
    for(const tower of towers)tower.hp=0;
    fort.hp=fort.maxHp/2;
    s.time=1200;s.status='victory';
    assert.equal(emperorFeat(s),false);
    assert.equal(encounterBonus(recordDuel(s,book,db)),50);
    if(f==='alliance')towers[0].hp=towers[1].hp=1;
    if(f==='horde')s.time=1199.9;
    if(f==='undead')row.ultimates=1;
    if(f==='grove')row.healing=2000;
    if(f==='storm')row.units.leviathan={casts:[1,0,0,0]};
    if(f==='oath')fort.hp++;
    s.status='defeat';
    assert.equal(emperorFeat(s),false);
    s.status='victory';
    assert.ok(emperorFeat(s));
    assert.equal(encounterBonus(recordDuel(s,book,db)),75);
    assert.equal(encounterBonus(recordDuel(s,duelRecords(db),db)),0);
  }
});

test('Custom, unfinished, locked and corrupted encounters cannot record a result',()=>{
  const db=memory();
  db.setItem('frontier-local-duels-v2','{"streak":-7,"entries":{"4/storm":{"wins":33},"0/grove":{"wins":-1}}}');
  const book=duelRecords(db),s=challenge(0,'grove').state;
  assert.deepEqual(book,{top:-1,streak:0,bestStreak:0,entries:{}});
  assert.equal(recordDuel(s,book,db),null);
  const late=challenge(4,'storm').state;
  late.status='victory';
  assert.equal(recordDuel(late,book,db),null);
  s.status='victory';s.muster.seed++;
  assert.equal(recordDuel(s,book,db),null);
  delete s.muster.campaign;
  assert.equal(recordDuel(s,book,db),null);
  assert.deepEqual(duelRecords(db),book);
});

test('Blocked storage keeps progress and streaks in the current session',()=>{
  const db={getItem(){throw Error();},setItem(){throw Error();}};
  const book=duelRecords(db),s=challenge(0,'storm').state;
  s.status='victory';
  assert.equal(encounterBonus(recordDuel(s,book,db)),50);
  assert.equal(book.top,0);
  assert.equal(book.temporary,true);
  assert.equal(book.streak,1);
});
