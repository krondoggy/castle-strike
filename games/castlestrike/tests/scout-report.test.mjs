import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, FACTION, unlock } from '../skirmish/armies.js';
import { teams, resume } from '../skirmish/lineup.js';
import { perspective } from '../skirmish/perspective.js';
import { counterFor, responseTo } from '../skirmish/scout.js';
import { scoreboard } from '../skirmish/reports.js';

test('Each scout row gives a local counter, using the guide pick when unlocked',()=>{
  const army={faction:'alliance',keep:1,slots:[null]};
  assert.equal(counterFor('grunt',army),'priest');
  army.keep=2;
  assert.equal(counterFor('grunt',army),'knight');
  for(const faction of FACTION){
    const hero=Object.values(CARDS).find(d=>d.faction===faction&&d.hero);
    const leader={faction,keep:3,slots:[hero,null]};
    for(const {id,role} of Object.values(CARDS)){
      const pick=counterFor(id,leader),d=CARDS[pick];
      assert.equal(d.faction,faction);
      assert.ok(!d.hero&&unlock(d)<=leader.keep);
      if(role==='flying')assert.ok(d.canHitAir);
      assert.equal(responseTo({total:1,groups:[{id}]},leader).id,pick);
    }
  }
});

test('The final report ranks recorded troops by points independently of the current formation',()=>{
  const game=teams({teamSize:1,frontier:true,opponentFaction:'horde'}),s=game.state;
  const {rows}=s.muster.ledger;
  const guard={damage:50,healing:0,taken:80,blocked:20,kills:1,losses:2};
  const healer={damage:10,healing:140,taken:0,blocked:0,kills:0,losses:0};
  Object.assign(rows[0],{damage:60,healing:140,taken:80,blocked:20,kills:1,losses:2,
    units:{footman:guard,priest:healer}});
  Object.assign(rows[3],guard,{units:{grunt:guard}});
  assert.doesNotMatch(scoreboard(s,false),/troop-breakdown|Solace|Ashfang/);
  const final=scoreboard(s,true);
  assert.equal(scoreboard(resume(game.serialize()).state,true),final);
  assert.equal(final.match(/class="troop-breakdown"/g).length,2);
  const report=final.split('Troop records for You')[1].split('</table>')[0];
  assert.match(final,/Solace · 60% of points/);
  assert.match(report,/Solace.*150 pts.*Sun Guard.*100 pts/);
  assert.match(report,/data-label="K \/ L">1 \/ 2<.*data-label="Absorbed">100</);
  assert.doesNotMatch(report,/Ashfang/);
  const east=scoreboard(perspective(s,3),true);
  assert.match(east.split('Troop records for You')[1].split('</table>')[0],/Ashfang/);
});

test('An empty report omits the breakdown and cast-only records avoid undefined shares',()=>{
  const {state:s}=teams({frontier:true,teamSize:2});
  assert.doesNotMatch(scoreboard(s,true),/troop-breakdown/);
  s.muster.ledger.rows[0].units.priest={
    damage:0,healing:0,taken:0,blocked:0,kills:0,losses:0,casts:[1,0,0,0],
  };
  const final=scoreboard(s,true);
  assert.match(final,/Solace.*0 pts/);
  assert.doesNotMatch(final,/% of points|NaN|Infinity|undefined/);
});
