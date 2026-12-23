import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, bridgeState, timeToTurn, marchPair, resume } from '../skirmish/lineup.js';
import { recording, playback } from '../skirmish/replay.js';
import { waveTotals } from '../skirmish/ledger.js';
import { inspectUnit } from '../skirmish/inspection.js';
import { perspective, perspectiveAudio, seatInView, takePerspectiveCasts } from '../skirmish/perspective.js';

function duel(){
  const game=teams({frontier:true,teamSize:1,humans:[0,3],faction:'alliance',opponentFaction:'horde'});
  assert.ok(game.command({type:'recruit',id:'footman',slot:23},0).ok);
  assert.ok(game.command({type:'recruit',id:'grunt',slot:23},3).ok);
  return game;
}

test('Each captain sees their own camp on the west and can preview orders without changing the simulation',()=>{
  const g=duel(),s=g.state;
  assert.equal(perspective(s,0),s);
  const snapshot=g.serialize();
  for(const seat of [0,3]){
    const view=perspective(s,seat,true);
    assert.notEqual(view,s);
    assert.notEqual(view.muster,s.muster);
    assert.notEqual(view.muster.leaders,s.muster.leaders);
    assert.equal(view.faction,s.muster.leaders[seat].faction);
    assert.equal(view.enemyFaction,s.muster.leaders[3-seat].faction);
    assert.equal(view.gold,s.muster.leaders[seat].gold);
    assert.equal(inspectUnit(view,{commander:0,slot:23}).id,seat===0?'footman':'grunt');
    const last=view.muster.log.at(-1);
    assert.equal(last.commander,3-seat);
    view.muster.leaders[0]=null;
    view.muster.log.push({type:'preview'});
    assert.equal(perspective(s,seat,true),view);
    assert.ok(view.muster.leaders[0]);
    assert.equal(view.muster.log.at(-1),last);
  }
  assert.equal(g.serialize(),snapshot);
  assert.ok(g.command({type:'hire',job:'gold'},3).ok);
  const east=perspective(s,3);
  assert.equal(east.muster.leaders[0].peasants.length,1);
  assert.equal(east.muster.log.at(-1).commander,0);
});

test('The eastern allies appear on the correct side in team matches',()=>{
  for(const teamSize of [2,3]){
    const g=teams({frontier:true,teamSize,humans:[0,3]});
    g.update(60);g.update(45);
    const s=g.state,east=perspective(s,3);
    for(let i=0;i<teamSize;i++){
      assert.equal(east.muster.leaders[i],s.muster.leaders[3+i]);
      assert.equal(east.muster.leaders[3+i],s.muster.leaders[i]);
      assert.equal(east.muster.ledger.rows[i],s.muster.ledger.rows[3+i]);
    }
    for(const u of east.units){
      const original=s.units.find(source=>source.id===u.id);
      assert.equal(u.commander,(original.commander+3)%6);
      assert.equal(u.team,u.commander<3?'player':'enemy');
    }
  }
});

test('The eastern view reflects the battlefield, preserves local formation coordinates and credits the correct captain',()=>{
  const g=duel(),s=g.state;
  g.update(35);
  const east=perspective(s,3);
  const ash=s.units.find(u=>u.commander===3),local=east.units.find(u=>u.id===ash.id);
  assert.equal(local.x,-ash.x);
  assert.equal(local.z,ash.z);
  assert.equal(local.heading,-ash.heading);
  assert.equal(local.commander,0);
  assert.equal(local.team,'player');
  assert.equal(local.targetId,ash.targetId.replace('player-','enemy-'));
  assert.equal(east.structures.find(b=>b.id===local.targetId).team,'enemy');
  assert.equal(east.muster.leaders[3].lastMarch.troops[0].id,'footman');
  assert.equal(inspectUnit(east,local.id).record.i,0);

  g.update(55);
  const snapshot=g.serialize();
  assert.equal(perspective(s,3),east);
  assert.equal(east.stats.kills,s.stats.losses);
  assert.equal(east.stats.losses,s.stats.kills);
  assert.equal(east.control,-s.control);
  assert.equal(bridgeState(east).owner,-bridgeState(s).owner||0);
  assert.equal(east.muster.ledger.rows[0].damage,s.muster.ledger.rows[3].damage);
  assert.equal(east.muster.ledger.timeline.at(-1).west,s.muster.ledger.timeline.at(-1).east);
  assert.equal(east.telemetry.summary.player.damage,s.telemetry.summary.enemy.damage);
  assert.equal(g.serialize(),snapshot);
});

test('Attack endpoints, audio, structures and final results flip together',()=>{
  const g=duel(),s=g.state;
  const shot={x:76,z:13,tx:68,tz:4,team:'enemy',sourceId:'enemy-tower-inner-7',targetId:'u1'};
  s.projectiles.push(shot);
  s.pendingAttacks.push(shot);
  s.effects.push(shot);
  s.status='victory';
  s.scenario={controlSeconds:{player:0,enemy:0},finishReason:'enemy-castle'};
  s.structures.find(b=>b.id==='enemy-castle').hp=0;
  s.muster.ledger.timeline.push({kind:'castle',team:'enemy',time:100,wave:2});
  const east=perspective(s,3);
  for(const list of [east.effects,east.projectiles,east.pendingAttacks]){
    assert.deepEqual(list[0],{...shot,x:-76,tx:-68,team:'player',sourceId:'player-tower-inner-7'});
  }
  assert.equal(east.status,'defeat');
  assert.equal(east.scenario.finishReason,'player-castle');
  assert.equal(east.structures.find(b=>b.id==='player-castle').hp,0);
  assert.equal(east.muster.ledger.timeline.at(-1).team,'player');
  const sound={kind:'collapse',team:'enemy',x:90,z:0,sourceId:'enemy-castle',targetId:null};
  assert.deepEqual(perspectiveAudio([sound],3),[{...sound,team:'player',x:-90,sourceId:'player-castle'}]);
  assert.deepEqual(perspectiveAudio([sound],0),[sound]);
});

test('Special animations drain once per client, even with mirrored or detached display states',()=>{
  const west=duel(),east=duel();
  for(const g of [west,east]){g.update(60);g.update(15);}
  const normal=takePerspectiveCasts(perspective(west.state,0,true));
  const mirrored=takePerspectiveCasts(perspective(east.state,3,true));
  assert.ok(normal.length>0);
  const flip=p=>({...p,x:-p.x});
  assert.deepEqual(mirrored,normal.map(c=>({...c,source:flip(c.source),
    targets:c.targets.map(flip),allies:c.allies.map(flip)})));
  assert.deepEqual(takePerspectiveCasts(perspective(east.state,3)),[]);
  assert.deepEqual(takePerspectiveCasts(west.state),[]);
});

test('Every teammate sees themselves first, with the same army, marching order and duel',()=>{
  for(const teamSize of [2,3]){
    const seats=[0,1,2,3,4,5].filter(i=>i%3<teamSize);
    const g=teams({frontier:true,teamSize,humans:seats,seed:4,faction:'storm',opponentFaction:'grove',allies:['oath','horde'],rivals:['','undead','alliance']});
    for(const i of seats.slice(1))assert.ok(g.command({type:'deputy',on:true},i).ok);
    const check=()=>{
      const s=g.state,m=s.muster;
      for(const seat of seats){
        const v=perspective(s,seat,true),at=i=>seatInView(i,seat,teamSize);
        assert.equal(at(seat),0);
        assert.equal(new Set(seats.map(at)).size,seats.length);
        for(const i of seats){
          assert.equal(v.muster.leaders[at(i)],m.leaders[i]);
          assert.equal(v.muster.ledger.rows[at(i)],m.ledger.rows[i]);
          assert.equal(timeToTurn(v,at(i)),timeToTurn(s,i));
        }
        assert.equal(v.gold,m.leaders[seat].gold);
        assert.equal(v.faction,m.leaders[seat].faction);
        if(s.wave)assert.equal(marchPair(v),at(marchPair(s)+(seat>=3?3:0)));
        const [mine,theirs]=waveTotals(v),sides=waveTotals(s);
        // Rows add up in another order, so allow for float rounding.
        for(const [seen,real] of [[mine,sides[seat<3?0:1]],[theirs,sides[seat<3?1:0]]])
          for(const key in real)assert.ok(Math.abs(seen[key]-real[key])<1e-6,key);
        s.units.forEach((u,k)=>{
          assert.equal(v.units[k].commander,at(u.commander));
          assert.equal(v.units[k].x,seat<3?u.x:-u.x);
        });
        if(m.interlude?.kind==='duel')for(const f of m.interlude.fighters){
          const seen=v.muster.interlude.fighters.find(e=>e.seat===at(f.seat));
          assert.deepEqual([seen.unitId,seen.hp,seen.z],[f.unitId,f.hp,f.z]);
        }
      }
    };
    check();
    let dueled=false;
    for(let i=0;i<200&&!dueled&&g.state.status==='playing';i++){g.update(4);dueled=g.state.muster.interlude?.kind==='duel';check();}
    assert.ok(dueled);
  }
});

test('A teammate can replay the battle from their own seat, including an AI handover',()=>{
  const g=teams({frontier:true,teamSize:2,humans:[0,1,3,4],faction:'storm',opponentFaction:'grove',allies:['oath',''],rivals:['','undead','']});
  assert.equal(g.command({type:'deputy',on:false},1).ok,false);
  for(const i of [0,3,4])assert.ok(g.command({type:'deputy',on:true},i).ok);
  g.update(60);
  assert.ok(g.command({type:'deputy',on:true},1).ok);
  g.update(30);
  assert.ok(g.command({type:'deputy',on:false},4).ok);
  assert.ok(g.command({type:'hire',job:'gold'},4).ok);
  g.update(60);
  // A save keeps who is away.
  assert.deepEqual(resume(g.serialize()).state.muster.away,[0,3,1]);
  for(const seat of [0,1,3,4]){
    const state=perspective(g.state,seat,true),tape=recording({state,online:true,seat});
    assert.ok(tape);
    const end=playback(JSON.parse(JSON.stringify(tape))).advance(tape.ticks);
    assert.equal(end.faction,state.faction);
    assert.deepEqual(end.muster.leaders.map(l=>l.gold),state.muster.leaders.map(l=>l.gold));
  }
});
