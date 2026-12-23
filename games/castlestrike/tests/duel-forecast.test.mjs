import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, matchTick, resume } from '../skirmish/lineup.js';
import { createInputs, deliver, inputReport, MAX_LEAD, nextInput, receive, validInputs } from '../skirmish/duel-inputs.js';
import { createForecast } from '../skirmish/duel-forecast.js';
import { duelView } from '../skirmish/perspective.js';

// Reach the first bridge duel once, then start every test from that save.
let saved;
function start(){
  saved??=(()=>{
    const g=teams({frontier:true,teamSize:1,faction:'alliance',opponentFaction:'alliance',humans:[0],seed:111,difficulty:'normal'});
    while(g.state.muster.interlude?.kind!=='pick')g.update(1);
    assert.ok(g.command({type:'hero',id:'aurelia'}).ok);
    // Nobody builds an army here, so keep the castles standing.
    while(g.state.muster.interlude?.kind!=='duel'){
      assert.equal(g.state.status,'playing');
      for(const t of g.state.structures)t.hp=t.maxHp;
      g.update(.5);
    }
    return g.serialize();
  })();
  return saved;
}

// A referee and a page with a delayed, uneven connection between them. The
// page sends one request at a time, as the real one does.
function link(delay){
  const referee=resume(start()),page=resume(start()),box=createInputs(1),orders=[];
  const forecast=createForecast(page.state,0),first=matchTick(referee.state.muster);
  const tick=()=>matchTick(referee.state.muster);
  const accept=(player,cmd)=>{if(referee.command(cmd,0).ok)orders.push({tick:tick(),cmd});};
  let time=0,busy=null,used=0;
  function serve(inputs){
    const target=first+Math.floor(time/100);
    while(tick()<target){
      referee.update((Math.max(tick()+1,Math.min(target,nextInput(box)))-tick())/10);
      deliver(box,tick(),accept);
    }
    if(inputs.length){
      assert.ok(validInputs(inputs));
      receive(box,0,inputs,tick());
      deliver(box,tick(),accept);
    }
    return structuredClone({tick:tick(),orders:orders.slice(used),inputs:inputReport(box,0)});
  }
  function read(data){
    for(const o of data.orders){
      page.update((o.tick-matchTick(page.state.muster))/10);
      assert.ok(page.command(o.cmd,0).ok);
      used++;
    }
    page.update((data.tick-matchTick(page.state.muster))/10);
  }
  forecast.confirm(null);
  return {forecast,referee,orders,step(ms){
    time+=ms;
    forecast.update(ms/1000);
    if(busy?.arrives!==undefined&&time>=busy.arrives){busy.data=serve(busy.inputs);delete busy.arrives;}
    if(busy&&time>=busy.back){
      read(busy.data);
      forecast.confirm(busy.data.inputs,time-busy.sent);
      busy=null;
    }
    if(!busy){
      const there=delay(time),back=delay(time+1);
      busy={inputs:structuredClone(forecast.unsent().slice(0,12)),sent:time,arrives:time+there,back:time+there+back};
    }
  }};
}

for(const [name,delay] of [['a quick connection',()=>15],['a slow one',()=>70],['an uneven one',t=>30+(t*7919%50)]]){
  test('On '+name+' the page shows every order at once and never has to correct a duel against the AI',()=>{
    const {forecast,referee,orders,step}=link(delay),seen=new Map();
    let sent=0,accepted=0,late=0;
    for(let t=0;t<14000&&forecast.active;t+=5){
      step(5);
      const d=forecast.duel;
      if(!d)break;
      if(!d.winner&&t>1000){
        const old=seen.get(d.tick),me=d.fighters[0];
        if(t%600===0){
          const side=t%1200?6:-6,before=me.goal;
          sent++;
          if(forecast.command({type:'duel',action:'move',x:side,z:side/2}).ok){
            accepted++;
            assert.deepEqual(forecast.duel.fighters[0].goal,{x:side,z:side/2});
            assert.notDeepEqual(before,forecast.duel.fighters[0].goal);
          }
        }else if(t%700===0&&d.tick>40){
          sent++;
          if(forecast.command({type:'duel',action:['q','w','guard','dash'][t/700%4],...(t/700%4===2?{}:{x:d.fighters[1].x,z:d.fighters[1].z})}).ok)accepted++;
        }
        // A tick may be drawn again only with newer orders of the player's own.
        const others=JSON.stringify([forecast.duel.fighters[1],forecast.duel.shots.filter(p=>p.seat===3)]);
        if(old&&old.count===accepted&&old.others!==others)late++;
        seen.set(d.tick,{others,count:accepted});
      }
    }
    assert.ok(accepted>8&&seen.size>60);
    assert.equal(late,0,'corrections');
    assert.ok(orders.length>=accepted-1);
    assert.ok(referee.state.muster.tick);
  });
}

test('Orders wait for their tick, count once when repeated and cannot reach far ahead',()=>{
  const box=createInputs(2),used=[],move={type:'duel',action:'stop'};
  const take=tick=>deliver(box,tick,(player,cmd)=>used.push([tick,player,cmd.action]));
  receive(box,0,[{n:1,at:12,cmd:move}],10);
  receive(box,1,[{n:1,at:11,cmd:{...move,action:'q'}}],10);
  take(10);assert.deepEqual(used,[]);assert.equal(nextInput(box),11);
  take(11);take(12);
  assert.deepEqual(used,[[11,1,'q'],[12,0,'stop']]);
  receive(box,0,[{n:1,at:12,cmd:move},{n:2,at:9999,cmd:move}],12);
  assert.equal(box.queue.length,1);
  assert.equal(nextInput(box),12+MAX_LEAD);
  assert.deepEqual(inputReport(box,0),{got:2,done:1});
  receive(box,0,[{n:3,at:13,cmd:move}],12);
  assert.ok(box.queue.at(-1).at>=box.queue[0].at,'Orders of one player keep their sequence');
  for(const bad of [null,[],[{n:0,at:1,cmd:move}],[{n:1,at:1.5,cmd:move}],[{n:1,at:1,cmd:{type:'hire'}}],Array(13).fill({n:1,at:1,cmd:move})])
    assert.equal(validInputs(bad),false);
});

test('The forecast never announces a winner before the referee does',()=>{
  const {forecast,referee,step}=link(()=>60);
  let announced=false;
  for(let t=0;t<48000&&forecast.active;t+=20){
    step(20);
    if(forecast.duel?.winner&&!announced){
      announced=true;
      assert.ok(referee.state.muster.interlude?.winner||referee.state.muster.duels?.length);
    }
  }
  assert.ok(announced);
  assert.equal(forecast.duel,null);
  assert.equal(duelView({fighters:[],shots:[],effects:[],zones:[]},0,1).fighters.length,0);
});
