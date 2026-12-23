import test from 'node:test';
import assert from 'node:assert/strict';
import { teams } from '../skirmish/lineup.js';
import { commandAI } from '../skirmish/commanders.js';
import { WORKS } from '../skirmish/fortifications.js';
import { pointOf } from '../skirmish/board.js';
import { CARDS } from '../skirmish/armies.js';

function game(seed=0,strongholds=true,humans=[0,1,2,3,4,5]){
  const g=teams({seed,strongholds,frontier:true,humans,allies:['alliance','alliance']});
  g.update(35);
  return g;
}

// Established bases have enough income and industry for the next decision
// to be tactical. Purchases still pass through the normal shop and ledger.
function ready(g,i,count,keep=3){
  const m=g.state.muster,l=m.leaders[i];
  Object.assign(l,{gold:3000,lumber:1000,keep,houses:5,industry:{gold:keep,lumber:keep},aiAt:m.tick,
    slots:Array(100).fill(null),plan:0,skills:keep===3?{footman:3}:{}});
  for(const key of Object.keys(l.forge))l.forge[key]=6;
  for(let j=0;j<count;j++)l.slots[j]={id:j===0?'archer':j===1&&count>7?'colossus':'footman',rank:1};
  l.peasants=Array.from({length:18},(_,j)=>{
    const job=j<(count<4?1:3)?'lumber':'gold';
    return {job,site:job,distance:0,work:0};
  });
  return l;
}

function decide(g,i=1,difficulty='normal'){
  let last;
  commandAI(g.state,i,(seat,cmd)=>{
    const r=g.command(cmd,seat);
    assert.ok(r.ok,cmd.type+' '+r.message);
    last=cmd;
    return r;
  },difficulty,200);
  return last;
}

test('Two allied commanders split real shared fortification bills instead of duplicating them',()=>{
  const g=game(0,true,[0,3,4,5]),m=g.state.muster;
  const first=ready(g,1,10),second=ready(g,2,10);
  g.update(.1);
  assert.ok(m.forts.player.archers&&m.forts.player.reinforced);
  assert.equal(first.gold,3000-WORKS.archers.gold);
  assert.equal(second.gold,3000-WORKS.reinforced.gold);
  assert.equal(first.lumber,1000-WORKS.archers.lumber);
  assert.equal(second.lumber,1000-WORKS.reinforced.lumber);
  assert.ok(!m.forts.enemy.archers&&!m.forts.enemy.reinforced);
});

test('Experienced commanders respond to deployed siege sooner and cannot see an unsent formation',()=>{
  for(const live of [false,true]){
    const g=game(),l=ready(g,1,5);
    // With this much lumber banked, the sharp AI keeps no woodcutters.
    for(const p of l.peasants)p.job=p.site='gold';
    g.state.muster.leaders[3].slots[10]={id:'ballista',rank:1};
    if(live)g.state.units.push({id:'test',unitId:'ballista',team:'enemy',x:1,z:0,hp:250});
    const order=decide(g,1,'hard');
    if(live){
      assert.deepEqual(order,{type:'fortify',id:'battery'});
      assert.equal(l.gold,3000-WORKS.battery.gold);
    }else assert.notEqual(order.type,'fortify');
  }
});

test('Ally siege requests use different paid equipment and place frontline machines ahead of artillery',()=>{
  for(const [seed,kit] of [[3,'ram'],[0,'trebuchet'],[1,'tower'],[2,undefined]]){
    const g=game(seed),l=ready(g,1,2,2);
    l.request={id:'siege',until:g.state.muster.tick+100};
    const order=decide(g);
    assert.equal(order.id,'ballista');
    assert.equal(order.siegeKit,kit);
    assert.equal(l.gold,3000-CARDS.ballista.cost);
    assert.equal(pointOf(order.slot,l.slots[order.slot]).x>0,kit==='ram'||kit==='tower');
  }
});

test('Repair crews follow an actual siege group and old battles retain standard equipment',()=>{
  for(const modern of [false,true]){
    const g=game(2,modern),l=ready(g,1,9);
    l.slots[8]={id:'ballista',rank:1};
    l.request={id:'siege',until:g.state.muster.tick+100};
    const order=decide(g);
    assert.equal(order.id,'ballista');
    assert.equal(order.siegeKit,modern?'crew':undefined);
    if(modern)assert.ok(Math.abs(pointOf(order.slot).z-pointOf(8).z)<3);
  }
});
