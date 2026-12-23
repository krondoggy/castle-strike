import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, resume, earnings } from '../skirmish/lineup.js';
import { forecast, gather, industryCost, loadSize, output, perMinute, tripTicks, workers } from '../skirmish/frontier.js';

const game=()=>teams({frontier:true});
const player=g=>g.state.muster.leaders[0];
function fund(g,gold,lumber){
  g.state.gold=player(g).gold=gold;
  player(g).lumber=lumber;
}
function order(g,type,job){
  const result=g.command({type,job});
  assert.equal(result.ok,true,result.message);
}
function rejected(g,type,job){
  const before=g.serialize();
  assert.equal(g.command({type,job}).ok,false);
  assert.equal(g.serialize(),before);
}

test('Empty keeps earn nothing until a paid hire delivers, including after reload',()=>{
  const g=game(),l=player(g);
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
  rejected(g,'assign','gold');
  rejected(g,'refundPeasant');
  g.update(30);
  assert.equal(l.gold,300);
  assert.equal(l.lumber,100);
  assert.equal(l.delivery,undefined);
  assert.deepEqual(forecast(l,1050),{gold:0,lumber:0});
  assert.equal(perMinute(l,'gold'),0);
  assert.equal(perMinute(l,'lumber'),0);
  const saved=resume(g.serialize()),leader=player(saved);
  order(saved,'hire','gold');
  assert.equal(leader.gold,225);
  assert.equal(perMinute(leader,'gold'),60);
  assert.equal(perMinute(leader,'lumber'),0);
  saved.update(19.8);
  assert.equal(leader.gold,225);
  saved.update(.1);
  assert.equal(leader.gold,245);
  assert.equal(leader.lumber,100);
  assert.equal(leader.peasants.length,1);
});

test('The first 75 gold stays available for a worker even after troop and building purchases',()=>{
  const g=game(),l=player(g);
  for(const slot of [0,1])assert.ok(g.command({type:'recruit',id:'footman',slot}).ok);
  assert.equal(l.gold,110);
  const before=g.serialize();
  for(const cmd of [{type:'upgrade',slot:0},{type:'recruit',id:'footman',slot:2},{type:'industry',job:'gold'}]){
    assert.match(g.command(cmd).message,/first peasant/);
    assert.equal(g.serialize(),before);
  }
  order(g,'hire','lumber');
  assert.equal(l.gold,35);
  assert.equal(perMinute(l,'lumber'),33);
  order(g,'refundPeasant');
  assert.equal(l.gold,110);
  rejected(g,'industry','lumber');
  order(g,'hire','gold');
  order(g,'assign','lumber');
  assert.equal(l.peasants.length,1);
  assert.equal(l.gold,35);
  const exact=game();
  fund(exact,145,100);
  order(exact,'industry','gold');
  order(exact,'hire','gold');
  assert.equal(player(exact).gold,0);
  exact.update(19.9);
  assert.equal(player(exact).gold,23);
});

test('Mine, sawmill and keep purchases charge both currencies, one site rank per keep tier',()=>{
  const g=game(),l=player(g);
  const prices={gold:[[70,30],[180,100],[270,160]],lumber:[[50,25],[100,60],[145,95]]};
  const keeps=[[320,50],[540,100]];
  let gold=2500,lumber=1200;
  fund(g,gold,lumber);
  for(let i=0;i<3;i++){
    for(const job of ['gold','lumber']){
      const [gCost,wCost]=prices[job][i];
      assert.deepEqual(industryCost(l,job),{gold:gCost,lumber:wCost});
      order(g,'industry',job);
      gold-=gCost;lumber-=wCost;
      assert.deepEqual([g.state.gold,l.gold,l.lumber],[gold,gold,lumber]);
      assert.equal(l.industry[job],i+1);
      assert.equal(loadSize(l,job),(job==='gold'?20:12)+3*(i+1));
      rejected(g,'industry',job);
    }
    if(i<2){
      order(g,'keep');
      gold-=keeps[i][0];lumber-=keeps[i][1];
      assert.deepEqual([g.state.gold,l.lumber],[gold,lumber]);
    }
  }
  assert.equal(industryCost(l,'gold'),null);
  assert.equal(industryCost(l,'lumber'),null);
  assert.equal(g.state.muster.ledger.rows[0].spent,2500-gold);
  assert.deepEqual(g.state.muster.log[0],{tick:0,type:'industry',job:'gold'});
  for(const ally of g.state.muster.leaders.slice(1))assert.deepEqual(ally.industry,{gold:0,lumber:0});
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});

test('Invalid site orders and insufficient resources leave the wallet and command log untouched',()=>{
  const g=game();
  for(const job of ['ore','constructor',null,undefined])rejected(g,'industry',job);
  order(g,'hire','gold');
  fund(g,69,30);rejected(g,'industry','gold');
  fund(g,70,29);rejected(g,'industry','gold');
  fund(g,320,49);rejected(g,'keep');
  fund(g,320,50);order(g,'keep');
  fund(g,540,99);rejected(g,'keep');
  const classic=teams();
  rejected(classic,'industry','gold');
  classic.state.gold=player(classic).gold=320;
  order(classic,'keep');
  assert.equal(classic.state.gold,0);
  assert.equal(player(classic).industry,undefined);
});

test('Site upgrades count at deposit, including loads already on the road, and change sustained rates',()=>{
  const g=game(),l=player(g);
  fund(g,270,100);
  order(g,'hire','gold');order(g,'hire','lumber');
  g.update(19.8);
  order(g,'industry','gold');order(g,'industry','lumber');
  assert.deepEqual([l.gold,l.lumber],[0,45]);
  assert.deepEqual(forecast(l,1),{gold:0,lumber:0});
  assert.deepEqual(forecast(l,2),{gold:23,lumber:0});
  g.update(.1);
  assert.deepEqual(l.delivery,{tick:199,gold:23,lumber:0});
  g.update(1.7);
  assert.deepEqual(l.delivery,{tick:216,gold:0,lumber:15});
  assert.deepEqual([l.gold,l.lumber],[23,60]);
  assert.equal(earnings(g.state,0),Math.round(23*100/tripTicks('gold',0)));
  assert.equal(output(l,'lumber'),Math.round(15*100/tripTicks('lumber',1)));
  assert.equal(perMinute(l,'gold'),Math.round(23*600/tripTicks('gold',0)));
  assert.equal(perMinute(l,'lumber'),Math.round(15*600/tripTicks('lumber',1)));
});

test('Forecast excludes the march tick and follows queued transfers for every subsequent load',()=>{
  const g=game(),l=player(g);
  order(g,'hire','gold');
  order(g,'industry','gold');
  g.update(16);
  order(g,'assign','lumber');
  assert.ok(l.peasants.some(p=>p.job!==p.site));
  const source=structuredClone(l);
  const simulation=structuredClone(l);
  for(let t=1;t<=1050;t++){
    assert.deepEqual(forecast(l,t),{gold:simulation.gold-l.gold,lumber:simulation.lumber-l.lumber});
    simulation.gold+=gather(simulation,g.state.muster.tick+t);
  }
  assert.deepEqual(l,source);
});

test('Older Frontier keeps acquire zero ranks and corrupt industry data is rejected',()=>{
  const g=game();
  g.update(12);
  const old=JSON.parse(g.serialize());
  for(const l of old.muster.leaders)delete l.industry;
  const restored=resume(old);
  assert.deepEqual(restored.state.muster.leaders,g.state.muster.leaders);
  for(const bad of [null,[],{},'gold',{gold:1},{gold:-1,lumber:0},{gold:0,lumber:1.5},
    {gold:2,lumber:0},{gold:0,lumber:0,ore:1}]){
    const raw=JSON.parse(g.serialize());
    raw.muster.leaders[0].industry=bad;
    assert.throws(()=>resume(raw));
  }
  const classic=JSON.parse(teams().serialize());
  classic.muster.leaders[0].industry={gold:0,lumber:0};
  assert.throws(()=>resume(classic));
});

test('AI commanders fund industry alongside their armies, while the player retains manual control',()=>{
  const g=game(),l=player(g);
  for(let i=0;i<19;i++)g.update(45);
  assert.equal(l.peasants.length,0);
  assert.equal(workers(l,'lumber'),0);
  assert.deepEqual(l.industry,{gold:0,lumber:0});
  for(const ai of g.state.muster.leaders.slice(1)){
    assert.ok(ai.industry.gold>=1&&ai.industry.lumber>=1);
    assert.ok(ai.slots.filter(Boolean).length>=5&&ai.sent>5);
    assert.ok(ai.gold>=0&&ai.lumber>=0);
    assert.ok(workers(ai,'lumber')>0&&workers(ai,'gold')>0);
  }
  assert.equal(resume(g.serialize()).serialize(),g.serialize());
});
