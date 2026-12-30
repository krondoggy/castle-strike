import test from 'node:test';
import assert from 'node:assert/strict';
import {createReferee} from '../skirmish/friendly-match.js';
import {liveMatch,replica} from '../skirmish/online.js';
import {PICK_TICKS,WAVE,matchTick} from '../skirmish/lineup.js';
import {waveAt} from '../skirmish/campaign.js';
import {mirrorDuel} from '../skirmish/duel-combat.js';
import {recoveryOf} from '../skirmish/duel-skills.js';
import {recording,playback} from '../skirmish/replay.js';
import {heroLevel,SPELL_TIER,ULTIMATE_TIER,ULTIMATE_LEVEL} from '../skirmish/lane-training.js';

const at=wave=>waveAt({quickStart:true},wave);
const draft=at(5),RECOVERY=recoveryOf({stance:true});
const pick=id=>({type:'hero',id});
const duel=(action,x,z)=>({type:'duel',action,...(x===undefined?{}:{x,z})});
const wire=value=>JSON.parse(JSON.stringify(value));

// Drive the actual referee. Keep both captains connected, without mutating
// the clock, inventory, hero choices or combatants inside a game.
function battle(opponentFaction='storm'){
  let tick=0;
  const handle=createReferee({direct:false, teamSize:1,faction:'alliance',opponentFaction,seed:111,
    hostName:'Host',guestName:'Guest',id:'bridge',now:()=>tick*100});
  const poll=(seat,after=0)=>wire(handle(seat,'sync',{after}));
  function advance(to){
    assert.ok(to>=tick);
    while(tick<to){
      tick=Math.min(tick+500,to);
      for(const seat of [0,3]){
        const reply=poll(seat);
        assert.equal(reply.phase,'playing',reply.reason);
        assert.equal(reply.tick,tick);
      }
    }
  }
  return {advance,poll,handle,order:(seat,cmd)=>handle(seat,'order',{cmd}),
    sync:(seat,client)=>client.sync(poll(seat,client.offset))};
}

test('A friendly draft waits for both human captains, resumes for the second pick and survives a reconnect',()=>{
  const b=battle();
  b.advance(draft-1);
  assert.throws(()=>b.order(0,pick('aurelia')));
  b.advance(draft);
  const host=replica(b.poll(0)),guest=replica(b.poll(3));
  for(const {state:s} of [host,guest]){
    assert.equal(s.muster.interlude.kind,'pick');
    assert.equal(s.muster.interlude.duration,PICK_TICKS);
    assert.equal(s.wave,5);
  }
  assert.throws(()=>b.order(0,pick('astrid')));
  assert.throws(()=>b.order(3,{type:'hire',job:'gold'}));
  assert.equal(guest.preview(pick('astrid')).ok,true);
  assert.equal(guest.state.muster.leaders[0].heroChoice,'astrid');
  guest.reset();
  assert.equal(guest.state.muster.leaders[0].heroChoice,undefined);
  b.order(3,pick('astrid'));
  assert.throws(()=>b.order(3,pick('orrin')));
  b.advance(draft+31);
  b.sync(0,host);b.sync(3,guest);
  const reconnect=replica(b.poll(3));
  assert.equal(host.state.muster.leaders[3].heroChoice,'astrid');
  assert.equal(reconnect.state.muster.leaders[0].heroChoice,'astrid');
  for(const {state:s} of [host,guest,reconnect]){
    assert.equal(s.muster.tick,draft);
    assert.equal(s.muster.interlude.tick,31);
    assert.equal(matchTick(s.muster),draft+31);
  }
  b.order(0,pick('cassian'));
  b.advance(draft+32);
  for(const [seat,client] of [[0,host],[3,guest],[3,reconnect]]){
    b.sync(seat,client);
    const m=client.state.muster;
    assert.equal(m.interlude,undefined);
    assert.equal(m.tick,draft+1);
    assert.equal(m.leaders[seat].heroChoice,'cassian');
    assert.equal(m.leaders[3-seat].heroChoice,'astrid');
    assert.deepEqual(m.log.map(o=>[o.tick,o.commander]),[[draft,3-seat],[draft+31,seat]]);
  }
});

test('A late friendly pick cannot replace the faction default, including after reconnect',()=>{
  const b=battle();
  b.advance(draft+5);
  b.order(0,pick('aurelia'));
  b.advance(draft+PICK_TICKS);
  assert.throws(()=>b.order(3,pick('astrid')));
  const {state}=replica(b.poll(3));
  assert.equal(state.muster.leaders[0].heroChoice,'tor');
  assert.equal(state.muster.interlude,undefined);
  assert.equal(state.muster.log.length,1);
  const tape=recording({state,seat:3,online:true});
  assert.equal(playback(tape).advance(tape.ticks).muster.leaders[0].heroChoice,'tor');
});

test('East-side talents, a lost reply and a duel reward stay mirrored through a reconnect and replay seeks',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  // Matching armies keep the lane intact. The break places a playback
  // checkpoint inside the duel while both move orders are pending.
  const b=battle('alliance'),delay=PICK_TICKS-20,bridge=at(20)+delay;
  // Each hero marches once and holds the road. Give both sides troops to
  // defeat, so the surviving heroes still earn XP.
  for(const seat of [0,3])for(const slot of [44,45])b.order(seat,{type:'recruit',id:'footman',slot});
  b.advance(draft);b.order(0,pick('aurelia'));
  b.advance(draft+delay);b.order(3,pick('aurelia'));
  b.order(0,{type:'learn',tier:SPELL_TIER,choice:1});
  b.order(3,{type:'learn',tier:SPELL_TIER,choice:2});
  const ultimate={type:'learn',tier:ULTIMATE_TIER,choice:1};
  assert.throws(()=>b.order(3,ultimate));
  // Allow the two heroes to earn XP fighting their opposing marches.
  b.advance(at(18)+delay);
  for(const seat of [0,3])b.order(seat,{type:'learn',tier:0,choice:1});
  b.order(3,ultimate);
  b.advance(bridge);
  const failures=[],connections=[];
  let loseReply=false;
  function join(seat){
    return liveMatch(b.poll(seat),{
      send(action,payload){
        const reply=b.handle(seat,action,wire(payload));
        if(loseReply&&seat===3&&action==='duel'){
          loseReply=false;
          throw Error('The order arrived but its reply was lost');
        }
        return wire(reply);
      },
      connection:down=>connections.push([seat,down]),fault:message=>failures.push(message),
      done:reply=>assert.fail(reply.reason),
    });
  }
  const host=join(0),guest=join(3),west=host.state.muster;
  const phase=client=>client.state.muster.interlude;
  async function sync(tick,wait=100){
    b.advance(tick);
    t.mock.timers.tick(wait);
    await Promise.resolve();
    for(const client of [host,guest])assert.equal(matchTick(client.state.muster),tick);
    if(phase(host))assert.deepEqual(phase(guest),mirrorDuel(phase(host)));
  }
  async function send(client,cmd){
    const result=client.command(cmd);
    assert.ok(result.ok,result.message);
    await Promise.resolve();
  }
  assert.equal(west.interlude.kind,'duel');
  const east=guest.state.muster.leaders[0];
  assert.ok(heroLevel(east)>=ULTIMATE_LEVEL);
  assert.deepEqual(east.spellRanks,[0,1,0,0]);
  assert.deepEqual(west.leaders[0].spellRanks,[1,0,0,0]);
  assert.deepEqual(west.leaders[3],east);
  const xp=east.heroXp;
  assert.deepEqual(west.interlude.fighters[0].build,[1,0,0,0,0]);
  assert.deepEqual(west.interlude.fighters[1].build,[1,0,1,0,0]);
  assert.ok(west.interlude.fighters[0].ultimateLocked);
  assert.equal(guest.command(duel('q',8,0)).ok,false);
  assert.throws(()=>b.order(0,duel('move',999,0)));
  assert.throws(()=>b.order(3,{...duel('move',1,2),seat:0}));
  assert.throws(()=>b.order(0,{type:'hire',job:'gold'}));
  // On a connection without delay the page plays at the referee's tick.
  for(let i=1;i<20;i++)await sync(bridge+i);
  await send(host,duel('move',-6,0));
  await send(guest,duel('move',-5,1));
  await sync(bridge+20);
  assert.deepEqual(phase(host).fighters[1].goal,{x:5,z:1});
  assert.deepEqual(phase(guest).fighters[0].goal,{x:-5,z:1});
  // Cross the larger bridge to bring both captains into projectile range.
  const combat=bridge+phase(host).start+18;
  await sync(combat);
  await send(host,duel('stop'));
  await send(guest,duel('stop'));
  // The page knows the recovery at once, before the referee answers.
  assert.ok(guest.command(duel('q',8,0)).ok);
  assert.ok(phase(guest).shots.length);
  assert.equal(guest.command(duel('w',8,0)).ok,false);
  await Promise.resolve();
  await sync(combat+1);
  assert.ok(phase(guest).shots[0].vx>0&&phase(host).shots[0].vx<0);
  assert.ok(phase(guest).shots.every(p=>p.action==='q'));
  assert.deepEqual(failures,[]);
  assert.equal(b.poll(0).orders.filter(o=>o.cmd.action==='w').length,0);
  await sync(combat+RECOVERY);
  await send(guest,duel('w',8,0));
  await sync(combat+RECOVERY+1);
  assert.ok(phase(guest).shots.some(p=>p.action==='w'&&p.vx>0));
  await sync(combat+2*RECOVERY);
  await send(guest,duel('e',8,0));
  await sync(combat+2*RECOVERY+1);
  const fired=structuredClone(phase(guest));
  assert.ok(fired.zones[0].x>0&&phase(host).zones[0].x<0);
  assert.deepEqual(phase(replica(b.poll(3))),fired);
  const canonical=b.poll(0).orders.find(o=>o.cmd.action==='q');
  assert.deepEqual(canonical,{tick:combat,seat:3,cmd:duel('q',-8,0)});
  await sync(combat+30);
  const victim=phase(host).fighters[0];
  assert.ok(victim.hp<victim.maxHp);
  loseReply=true;
  await send(guest,duel('dash',-5,3));
  assert.equal(guest.command(duel('move',2,3)).ok,false);
  await sync(combat+42,1200);
  assert.deepEqual(connections,[[3,true],[3,false]]);
  assert.deepEqual(failures,[]);
  assert.equal(b.poll(0).orders.filter(o=>o.cmd.action==='dash').length,1);
  assert.deepEqual(phase(replica(b.poll(3))),phase(guest));
  await sync(combat+50);
  await send(guest,duel('r',7,0));
  await sync(combat+51);
  assert.ok(phase(host).zones.some(z=>z.action==='r'&&z.x<0));
  assert.deepEqual(phase(replica(b.poll(3))),phase(guest));
  await sync(bridge+fired.end);
  assert.equal(phase(host).winner,'enemy');
  assert.equal(phase(guest).winner,'player');
  assert.equal(host.state.muster.tick,at(20));
  await sync(bridge+fired.duration);
  const reward={type:'reward',id:'treasury'};
  assert.equal(host.command(reward).ok,false);
  assert.throws(()=>b.order(0,reward));
  const {gold,lumber}=guest.state.muster.leaders[0];
  await send(guest,reward);
  await sync(bridge+fired.duration);
  const rejoined=replica(b.poll(3)).state.muster;
  assert.deepEqual(rejoined.duels,guest.state.muster.duels);
  assert.equal(rejoined.leaders[0].gold,gold+50);
  assert.equal(rejoined.leaders[0].lumber,lumber+20);
  assert.deepEqual(rejoined.leaders[0].build,[1,0,1,0,0]);
  assert.equal(rejoined.leaders[0].heroXp,xp);
  assert.deepEqual(rejoined.leaders[0].spellRanks,[0,1,0,0]);
  assert.throws(()=>b.order(3,reward));
  const next=bridge+fired.duration+WAVE;
  await sync(next);
  const tapes=[];
  for(const client of [host,guest]){
    const m=client.state.muster;
    assert.equal(client.state.wave,21);
    assert.equal(m.interlude,undefined);
    assert.deepEqual(m.duels,[{wave:20,winner:client.seat===3?'player':'enemy',reward:'treasury',picked:at(20)}]);
    const tape=wire(recording(client));
    tapes.push(tape);
    assert.deepEqual([tape.waves[4],tape.waves[19],tape.waves[20]],[draft,bridge,next]);
    const film=playback(tape);
    assert.deepEqual(film.advance(next).muster.duels,m.duels);
    const mid=film.advance(combat+2*RECOVERY+1).muster;
    assert.equal(mid.leaders[3-client.seat].heroXp,xp);
    assert.deepEqual(mid.leaders[3-client.seat].spellRanks,[0,1,0,0]);
    assert.deepEqual(mid.interlude,client.seat===3?fired:mirrorDuel(fired));
    assert.equal(film.advance(draft+1).muster.interlude.kind,'pick');
    const replayed=film.advance(next).muster;
    assert.deepEqual(replayed.duels,m.duels);
    for(const i of [0,3]){
      assert.equal(replayed.leaders[i].heroXp,m.leaders[i].heroXp);
      assert.deepEqual(replayed.leaders[i].spellRanks,m.leaders[i].spellRanks);
    }
  }
  assert.deepEqual(tapes[0].log,tapes[1].log);
});
