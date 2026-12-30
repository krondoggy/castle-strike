import test from 'node:test';
import assert from 'node:assert/strict';
import { createReferee } from '../skirmish/friendly-match.js';
import { replica } from '../skirmish/online.js';

const settings = {teamSize:1, faction:'alliance', opponentFaction:'horde', seed:42,
  id:'friendly', hostName:'Atlas', guestName:'Bea'};
function match(options) {
  let time = 9000;
  return {
    handle:createReferee({direct:false, ...settings, ...options, now:() => time}),
    wait:ms => { time += ms; },
  };
}

for (const teamSize of [1,2,3]) {
  test('friendly ' + teamSize + 'v' + teamSize + ' keeps two perspectives in sync across the first wave', () => {
    const {handle,wait} = match({teamSize});
    const start = handle(0,'sync',{id:'friendly', after:0});
    assert.equal(start.phase,'playing');
    assert.equal(start.friendly,true);
    assert.equal(start.teamSize,teamSize);
    assert.equal(start.tick,0);
    assert.equal(start.opponent,'Bea');
    const west = replica(start);
    const east = replica(handle(3,'sync'));
    const hire = {type:'hire', job:'gold'};
    const cmd = {type:'recruit', id:'grunt', slot:5};
    west.sync(handle(0,'order',{cmd:hire}));
    hire.job = 'lumber';
    wait(255);
    const response = handle(3,'order',{cmd, tick:8888, seat:0});
    assert.equal(response.opponent,'Atlas');
    assert.deepEqual(response.orders,[
      {tick:0,seat:0,cmd:{type:'hire',job:'gold'}},
      {tick:2,seat:3,cmd},
    ]);
    east.sync(JSON.parse(JSON.stringify(response)));
    wait(35000);
    west.sync(handle(0,'sync',{after:west.offset}));
    east.sync(handle(3,'sync',{after:east.offset}));
    for (const view of [west,east]) {
      assert.equal(view.offset,2);
      assert.equal(view.state.muster.tick,352);
      assert.equal(view.state.wave,1);
      assert.deepEqual(view.state.muster.humans,[0,3]);
    }
    assert.deepEqual(west.state.muster.leaders[3],east.state.muster.leaders[0]);
    const own = east.state.units.find(u => u.commander === 0);
    const rival = west.state.units.find(u => u.commander === 3);
    assert.equal(own.unitId,'grunt');
    assert.equal(own.x,-rival.x);
  });
}

test('friend inputs cannot override seat, funds, time, or a final result', () => {
  assert.throws(() => match({teamSize:4}), /battle size/);
  assert.throws(() => match({guestName:'<img>'}), /letters/);
  const {handle,wait} = match({opponentFaction:'alliance'});
  assert.throws(() => handle(1,'sync'), /captain/);
  assert.throws(() => handle(0,'winner'), /action/);
  assert.throws(() => handle(3,'resign',{id:'stale'}), {status:404});
  assert.throws(() => handle(3,'sync',{after:1}), /offset/);
  for (const cmd of [
    {type:'grant', gold:999}, {type:'hire', job:'gold', seat:0},
    {type:'move', slot:0, to:1, point:{x:null,z:0}}, {type:'recruit',id:'grunt',slot:0},
    {type:'upgrade',slot:'1'}, {type:'hire',job:{}}, {type:'keep'},
  ]) assert.throws(() => handle(3,'order',{cmd}), {status:400});
  const end = handle(0,'resign');
  assert.equal(end.winner,3);
  assert.equal(end.phase,'finished');
  assert.equal(end.delta,0);
  assert.equal(end.rating,null);
  assert.deepEqual(end.orders,[]);
  wait(80000);
  assert.deepEqual(handle(0,'order',{cmd:{type:'hire',job:'gold'}}),end);
  assert.equal(handle(3,'resign').winner,3);
});

test('a single disconnect forfeits, a stalled host and guest cancel together', () => {
  const a = match();
  a.wait(50000);
  a.handle(0,'sync');
  a.wait(15000);
  const result = a.handle(0,'sync');
  assert.equal(result.winner,0);
  assert.equal(result.tick,600);
  assert.equal(a.handle(3,'sync').winner,0);
  const b = match();
  b.wait(61000);
  assert.equal(b.handle(3,'sync').phase,'cancelled');
  assert.equal(b.handle(0,'sync').winner,null);
});

test('castle destruction is replayable on both sides of a friendly battle', () => {
  const {handle,wait} = match();
  const order = cmd => handle(0,'order',{cmd});
  order({type:'recruit',id:'footman',slot:0});
  order({type:'recruit',id:'footman',slot:1});
  order({type:'hire',job:'gold'});
  let end;
  for (let n=1; n<=40; n++) {
    wait(50000);
    handle(0,'sync');
    end = handle(3,'sync');
    if (end.phase !== 'playing') break;
    if (n%2===0 && n<=8) order({type:'upgrade',slot:n%4===2?0:1,...(n>4 ? {branch:1} : {})});
  }
  assert.equal(end.reason,'Castle destroyed.');
  assert.equal(end.winner,0);
  assert.equal(replica(end).state.status,'defeat');
  assert.equal(replica(handle(0,'sync')).state.status,'victory');
});
