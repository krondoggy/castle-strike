import { FACTION, teams, matchTick } from './lineup.js';

const DISCONNECT_MS = 60_000;
const GAME_MS = 60 * 60_000;
const fields = {
  tactic:['slot','id','group'],
  learn:['tier','choice'], reward:['id'],
  duel:['action','x','z'],
  hire:['job'], assign:['job'], industry:['job'], house:[], keep:[], refundPeasant:[], dismissPeasant:['count'],
  recruit:['id','slot','point'], move:['slot','to','point'], sell:['slot'], upgrade:['slot','branch'],
  skill:['id'], forge:['tech'], tradition:['id'], hero:['id'], talent:['id','branch','capstone'], formation:['id'],
};

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), {status});
}

// The host's local UI passes objects directly. Keep an immutable, bounded
// copy of every accepted order so later edits cannot change a replay.
function copyOrder(cmd) {
  check(typeof cmd?.type === 'string' && Object.hasOwn(fields, cmd.type), 'Invalid order.');
  const copy = {type:cmd.type};
  for (const key of Object.keys(cmd)) {
    if (key === 'type') continue;
    check(fields[cmd.type].includes(key), 'Invalid order.');
    const value = cmd[key];
    if (value === undefined) continue;
    if (key === 'point') {
      check(Number.isFinite(value?.x) && Number.isFinite(value?.z), 'Invalid position.');
      copy.point = Object.freeze({x:value.x, z:value.z});
    } else if(cmd.type==='duel'){
      check(key==='action'?typeof value==='string'&&value.length<=8:Number.isFinite(value)&&Math.abs(value)<=100,'Invalid duel order.');
      copy[key]=value;
    } else {
      const text = key === 'id' || key === 'job' || key === 'tech';
      check(text ? typeof value === 'string' && value.length <= 40 : Number.isInteger(value), 'Invalid order.');
      copy[key] = value;
    }
  }
  return Object.freeze(copy);
}

// Start only after both briefings. The host owns the clock and validates
// both camps. No ratings or accounts are ever touched by this simulation.
export function createReferee({teamSize, faction, opponentFaction, seed, id, hostName, guestName,
  now = () => performance.now()}) {
  check([1,2,3].includes(teamSize) && FACTION.includes(faction) && FACTION.includes(opponentFaction),
    'Choose a battle size and faction.');
  check([hostName,guestName].every(name => typeof name === 'string' && /^[A-Za-z0-9_]{2,16}$/.test(name)),
    'Use 2-16 letters, numbers or underscores.');
  check(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Invalid battle seed.');
  const game = teams({frontier:true, humans:[0,3], teamSize, faction, opponentFaction, seed});
  const started = now(), seen = [started,started], counts = [0,0], orders = [];
  const {muster} = game.state;
  let phase = 'playing', winner = null, reason = '';

  function finish(seat, message) {
    phase = seat === null ? 'cancelled' : 'finished';
    winner = seat;
    reason = message;
  }

  function advance(time) {
    const drop = Math.min(...seen) + DISCONNECT_MS;
    const end = started + GAME_MS;
    const target = Math.floor((Math.min(time, drop, end) - started) / 100);
    if (target > matchTick(muster)) {
      game.update((target - matchTick(muster)) / 10);
      game.drainAudioEvents();
      if (game.state.status !== 'playing') {
        return finish(game.state.status === 'victory' ? 0 : 3, 'Castle destroyed.');
      }
    }
    if (time >= end) return finish(null, 'One-hour time limit reached.');
    if (time >= drop) {
      if (time - Math.max(...seen) >= DISCONNECT_MS - 5000) return finish(null, 'Both commanders disconnected.');
      finish(seen[0] < seen[1] ? 3 : 0, 'Commander disconnected.');
    }
  }

  return function handle(seat, action, payload = {}) {
    check(seat === 0 || seat === 3, 'Invalid captain.');
    check(['sync','order','resign'].includes(action), 'Unknown action.');
    check(payload && (payload.id === undefined || payload.id === id), 'Battle unavailable.', 404);
    const {after = 0} = payload;
    check(Number.isInteger(after) && after >= 0 && after <= orders.length, 'Invalid order offset.');
    const time = now(), index = seat / 3;
    if (phase === 'playing') advance(time);
    if (phase === 'playing') {
      seen[index] = time;
      if (action === 'resign') finish(3 - seat, 'Commander resigned.');
      if (action === 'order') {
        check(counts[index] < 12500, 'Order limit reached.', 429);
        const cmd = copyOrder(payload.cmd);
        const result = game.command(cmd, seat);
        check(result.ok, result.message);
        counts[index]++;
        orders.push(Object.freeze({tick:matchTick(muster), seat, cmd}));
      }
    }
    return {
      id, teamSize, seat, opponent:seat === 0 ? guestName : hostName, faction, opponentFaction, seed,
      tick:matchTick(muster), phase, ready:true, after, orders:orders.slice(after), winner, reason,
      friendly:true, delta:0, rating:null,
    };
  };
}
