import test from 'node:test';
import assert from 'node:assert/strict';
import {teams} from '../skirmish/lineup.js';
import {forecast,recruitTicks,recruitWait} from '../skirmish/frontier.js';

const fresh=()=>teams({frontier:true,direct:true,teamSize:1,humans:[0,3],faction:'alliance'});

test('The shop counts every scheduled coin before deployment, even mid-cycle',()=>{
  const g=fresh(),m=g.state.muster,l=m.leaders[0];
  assert.ok(g.command({type:'mine'}).ok);
  const wallet=[l.gold];
  for(let i=1;i<=700;i++){
    g.update(.1);
    wallet.push(l.gold);
  }
  for(const march of [350,700]){
    for(let now=march-350;now<march;now++){
      const predicted=forecast(l,march-now,now);
      assert.deepEqual(predicted,{gold:wallet[march-1]-wallet[now],lumber:0},'tick '+now);
    }
  }
});

test('A two-gold payment can cover an odd shortfall, except on the march tick itself',()=>{
  const g=fresh(),m=g.state.muster,l=m.leaders[0];
  g.update(1.7);
  l.gold=g.state.gold=109;
  assert.equal(recruitTicks(l,'footman',3,null,m),Infinity);
  assert.match(recruitWait(l,'footman',3,m),/won’t cover it/);
  assert.equal(recruitTicks(l,'footman',4,null,m),3);
  assert.equal(g.command({type:'recruit',id:'footman',slot:49}).ok,false);
  g.update(.3);
  assert.ok(g.command({type:'recruit',id:'footman',slot:49}).ok);
  assert.equal(g.state.gold,1);
});
