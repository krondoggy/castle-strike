import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { FACTION, teams, resume, matchTick } from '../games/castlestrike/skirmish/lineup.js';
import { createInputs, deliver, inputReport, nextInput, receive, validInputs } from '../games/castlestrike/skirmish/duel-inputs.js';
import { ONLINE_ORDERS, TEXT_FIELDS } from '../games/castlestrike/skirmish/online-orders.js';
import { AI_TIERS, unlockedTier } from '../games/castlestrike/skirmish/ai-tiers.js';
import { createHold } from '../games/castlestrike/skirmish/pregame.js';
import { addRival, encounter, rivalBeaten, rivalCount, sameDoctrine } from '../games/castlestrike/skirmish/campaign.js';

const FORMATS = [1, 2, 3];
const PRESENCE_MS = 20_000, INVITE_MS = 90_000, READY_MS = 90_000;
const DISCONNECT_MS = 60_000, RETAIN_MS = 300_000, GAME_MS = 60 * 60_000;
// Matchmaking looks for a close rating first, then widens the search until
// anyone waiting for the same battle size will do. Both players must confirm
// a found match quickly, so a player who walked away can't hold up the other.
const MATCH_READY_MS = 45_000, MATCH_RANGE = 100, MATCH_WIDEN = 5, MATCH_ANYONE_MS = 60_000, REMATCH_MS = 30_000;
// Friend lobbies stay open while someone sends the link from another app.
const PARTY_AWAY_MS = 20_000, PARTY_GONE_MS = 10 * 60_000, MAX_PARTIES = 500, LARGEST = Math.max(...FORMATS);
const COOKIE = 'frontier_session';
// Ranked vs AI: one human captain against an AI tier they have unlocked, in
// a 1v1 the server simulates. Everyone starts at the first tier, and beating
// the highest unlocked tier opens the next. Each tier scores as a rival of
// its own rating, so beating a stronger tier is worth more.
const START_RATING = 1000, MAX_SOLO = 24;
const VISITOR_MS = 45_000, MAX_VISITORS = 5000, BOARD_SIZE = 10;
const RESTARTED = 'The arena restarted and this battle could not continue.';
const randomId = () => randomBytes(16).toString('hex');
const digest = token => createHash('sha256').update(token).digest('hex');
const formats = fn => Object.fromEntries(FORMATS.map(n => [n, fn(n)]));
const publicProfile = ({name, avatar, stats, ai}) => ({name, avatar, stats, ai});
const freshAi = () => ({rating:START_RATING, wins:0, losses:0, best:null, top:-1, beaten:AI_TIERS.map(() => 0)});
const active = m => m.phase === 'waiting' || m.phase === 'playing';
const username = value => typeof value === 'string' ? value.trim() : '';

class ArenaError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(ok, message, status = 400) {
  if (!ok) throw new ArenaError(status, message);
}

async function readAction(req) {
  check(req.method === 'POST', 'Use POST.', 405);
  check(req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json', 'Expected JSON.', 415);
  const origin = req.headers.origin;
  if (origin) {
    check(URL.canParse(origin) && new URL(origin).host === req.headers.host, 'Wrong origin.', 403);
  }
  check(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']), 'Wrong origin.', 403);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= 2048, 'Request too large.', 413);
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {}
  check(typeof data?.action === 'string', 'Choose an action.');
  return data;
}

// Only game inputs can enter the replay. Identity, time and outcomes come from
// the server. The same rules as single-player validate prices, slots and jobs.
function validateOrder(cmd) {
  const valid = typeof cmd?.type === 'string' && Object.hasOwn(ONLINE_ORDERS, cmd.type);
  if(cmd?.type==='duel')check(typeof cmd.action==='string'&&cmd.action.length<=8&&
    [cmd.x,cmd.z].every(v=>v===undefined||Number.isFinite(v)&&Math.abs(v)<=100),'Invalid duel order.');
  check(valid && Object.keys(cmd).every(k => k === 'type' || ONLINE_ORDERS[cmd.type].includes(k)), 'Invalid order.');
  if (cmd.point !== undefined) {
    check(Number.isFinite(cmd.point?.x) && Number.isFinite(cmd.point?.z), 'Invalid position.');
    cmd.point = {x:cmd.point.x, z:cmd.point.z};
  }
  for (const key of TEXT_FIELDS) {
    if (cmd[key] !== undefined) check(typeof cmd[key] === 'string' && cmd[key].length <= 40, 'Invalid order.');
  }
  for (const key of ['slot','to','branch','capstone','count','tier','choice','group']) {
    if (cmd[key] !== undefined) check(Number.isInteger(cmd[key]), 'Invalid order.');
  }
}

// Replace the whole file in a single rename, so a reader never sees half of it.
function writeWhole(file, data) {
  mkdirSync(path.dirname(file), {recursive:true, mode:0o700});
  const tmp = file + '.' + randomId() + '.tmp';
  try {
    writeFileSync(tmp, JSON.stringify(data), {mode:0o600, flag:'wx', flush:true});
    renameSync(tmp, file);
  } catch (error) {
    rmSync(tmp, {force:true});
    throw error;
  }
}

// One process owns the lobby and simulations. Profiles, hashed session keys
// and completed results are saved as they change, a win always together with
// its corresponding loss. Battles, friend lobbies and searches are saved by
// suspend() when the server is told to stop, and the next one picks them up.
export function createArena({
  file = process.env.ARENA_FILE || path.join(homedir(), '.castle-strike', 'arena.json'),
  now = Date.now,
  // How long a battle waits at zero while the players read the instructions.
  pregame = 0,
  // Ranked battles draw both factions. Tests pass a fixed picker.
  pick = list => list[randomBytes(1)[0] % list.length],
  // Runs a battle. Tests pass one with a known ending.
  simulate = teams,
  // New battles use Direct Strike rules. Battles saved before them carry on
  // under their own, and their tests turn this off.
  direct = true,
  // Behind a proxy every request arrives from the proxy's address. Name the
  // one header that proxy always overwrites (Fly-Client-IP on Fly.io), never
  // a client-supplied list such as X-Forwarded-For.
  clientIpHeader = process.env.ARENA_CLIENT_IP_HEADER,
  // Identifies the game code this server runs. A page with other code reloads
  // before it plays on, because both sides must simulate the same battle.
  build,
  // The admin page (/admin) is off until this password is set, as a Fly
  // secret in production. Use a long random value.
  adminToken = process.env.ARENA_ADMIN_TOKEN,
} = {}) {
  const adminDigest = adminToken?.length >= 16 ? createHash('sha256').update(adminToken).digest() : null;
  const ipHeader = clientIpHeader?.toLowerCase();
  const profiles = new Map(), sessions = new Map(), presence = new Map();
  const invites = new Map(), matches = new Map(), playing = new Map();
  const recent = new Map(), visitors = new Map();
  // Players looking for a ranked match, and each player's last ranked rival.
  const queue = new Map(), rivals = new WeakMap();
  // Friend lobbies by id. The first member is the host.
  const parties = new Map();
  let boardCache = null;
  function limit(key, maximum, time, message) {
    const times = (recent.get(key) || []).filter(t => time - t < 60_000);
    check(times.length < maximum, message, 429);
    times.push(time);
    recent.set(key, times);
  }
  function register(p) {
    profiles.set(p.name.toLowerCase(), p);
    sessions.set(p.hash, p);
  }
  if (existsSync(file)) {
    const store = JSON.parse(readFileSync(file, 'utf8'));
    if (store.version !== 1) throw Error('Unsupported Castle Strike leaderboard file');
    // Profiles saved before ranked vs AI start on its ladder at the AI rating.
    // Profiles from before tier unlocks keep credit for one win at the first tier.
    store.profiles.forEach(p => register({...p, ai:p.ai ? {top:p.ai.wins ? 0 : -1, beaten:AI_TIERS.map(() => 0), ...p.ai} : freshAi()}));
  }
  function persist() {
    writeWhole(file, {version:1, profiles:[...profiles.values()]});
    boardCache = null;
  }

  function signup({name, avatar}, req, res, time) {
    name = username(name);
    check(/^[A-Za-z0-9_]{2,16}$/.test(name), 'Use 2–16 letters, numbers or underscores.');
    check(FACTION.includes(avatar), 'Choose an avatar.');
    check(!profiles.has(name.toLowerCase()), 'That username is taken.', 409);
    // Use the connected address, or the trusted proxy's header when configured.
    const address = (ipHeader && req.headers[ipHeader]) || req.socket.remoteAddress;
    limit(address, 10, time, 'Too many signups. Try again in a minute.');
    const token = randomBytes(32).toString('hex');
    const p = {name, avatar, hash:digest(token), stats:formats(() => ({rating:1000, wins:0, losses:0})), ai:freshAi()};
    register(p);
    try { persist(); }
    catch (error) {
      profiles.delete(name.toLowerCase());
      sessions.delete(p.hash);
      throw error;
    }
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', COOKIE + '=' + token + '; Path=/api/arena; Max-Age=31536000; SameSite=Strict; HttpOnly' + (secure ? '; Secure' : ''));
    return p;
  }

  // Every commander is on every board from the moment it is created, at
  // the starting rating, so new players see their name right away.
  const ranked = (stats, size) => [...profiles.values()]
    .sort((a,b) => stats(b).rating - stats(a).rating || stats(b).wins - stats(a).wins ||
      (stats(a).best ?? Infinity) - (stats(b).best ?? Infinity) || a.name.localeCompare(b.name))
    .slice(0, size).map(publicProfile);
  // The vs AI board ranks by the strongest tier beaten, then by rating.
  const conquerors = size => [...profiles.values()]
    .sort((a,b) => b.ai.top - a.ai.top || b.ai.rating - a.ai.rating ||
      (a.ai.best ?? Infinity) - (b.ai.best ?? Infinity) || a.name.localeCompare(b.name))
    .slice(0, size).map(publicProfile);
  function standings(size) {
    return {boards:formats(n => ranked(v => v.stats[n], size)), ai:conquerors(size)};
  }
  function opponentName(m, p) {
    if (m.solo) return encounter(m.tier, m.opponentFaction).name;
    const mine = sideOf(m, m.players.indexOf(p));
    return m.players.filter((v, i) => sideOf(m, i) !== mine).map(v => v.name).join(' and ') || 'the AI';
  }

  function lobby(p, time) {
    const m = playing.get(p);
    if (p && !m) presence.set(p, time);
    return {
      me:p ? publicProfile(p) : null,
      online:[...presence.keys()].filter(v => v !== p && !playing.has(v)).map(publicProfile),
      ...standings(100),
      challenges:[...invites.values()].filter(c => c.from === p || c.to === p)
        .map(({id,from,to,teamSize}) => ({id,from:from.name,to:to.name,teamSize})),
      queue:queue.has(p) ? {teamSize:queue.get(p).teamSize, waited:Math.floor((time - queue.get(p).since) / 1000)} : null,
      searching:formats(n => [...queue].filter(([v,q]) => v !== p && q.teamSize === n).length),
      match:m ? {id:m.id,teamSize:m.teamSize,solo:!!m.solo,friendly:!!m.party,opponent:opponentName(m, p)} : null,
      tiers:AI_TIERS.map(({name, rating, blurb}) => ({name, rating, blurb})),
    };
  }

  // Factions are drawn when a battle is made, never chosen by the players,
  // and the two sides always differ.
  function draw() {
    const faction = pick(FACTION);
    return {faction, opponentFaction:pick(FACTION.filter(f => f !== faction))};
  }

  // Friends fill either side of their lobby. The AI takes the seats left over.
  const sideCount = (g, side) => g.members.filter(v => v.side === side).length;
  function resize(g, teamSize) {
    g.teamSize = teamSize;
    for (const v of [...g.members].reverse()) if (sideCount(g, v.side) > teamSize) v.side = 1 - v.side;
  }
  function launch(g, time) {
    const lines = [0,1].map(side => g.members.filter(v => v.side === side));
    // The match needs a player in its first seat.
    if (!lines[0].length) lines.reverse();
    const seated = lines.flatMap((line, k) => line.map((v, i) => ({...v, seat:3 * k + i})));
    const army = seat => seated.find(v => v.seat === seat)?.faction || '';
    const faction = army(0), mates = seated.some(v => v.seat % 3);
    open({party:g.id, teamSize:g.teamSize, faction, opponentFaction:army(3) || pick(FACTION.filter(f => f !== faction)),
      ...(mates && {allies:[army(1), army(2)], rivals:['', army(4), army(5)]}),
      players:seated.map(v => v.p), humans:seated.map(v => v.seat), difficulty:'normal', edge:0}, time);
  }

  // Each AI tier has six named rivals, one per faction. Meet the ones this
  // commander has not beaten first. The seed is new every time, but keeps the
  // rival's fighting style.
  function drawRival(p, tier) {
    const fresh = FACTION.filter(f => !rivalBeaten(p.ai.beaten[tier], f)), rivals = fresh.length ? fresh : FACTION;
    const faction = pick(FACTION.filter(f => rivals.some(r => r !== f)));
    const opponentFaction = pick(rivals.filter(r => r !== faction)), rival = encounter(tier, opponentFaction);
    let seed;
    do seed = randomBytes(4).readUInt32LE(); while (!sameDoctrine(seed, rival));
    return {faction, opponentFaction, seed};
  }

  const seatOf = (g, p) => g.members.find(v => v.p === p);
  function party(g, p, time) {
    seatOf(g, p).seen = time;
    const m = playing.get(p);
    return {
      party:{id:g.id, teamSize:g.teamSize, host:g.members[0].p.name, members:g.members.map(v => ({
        name:v.p.name, faction:v.faction, side:v.side, busy:playing.has(v.p), away:!playing.has(v.p) && time - v.seen >= PARTY_AWAY_MS,
      }))},
      match:m?.party === g.id ? {id:m.id} : null,
    };
  }
  // The next member becomes the host. An empty lobby closes.
  function leaveParty(g, p) {
    g.members = g.members.filter(v => v.p !== p);
    if (!g.members.length) parties.delete(g.id);
  }
  function partyAction(action, {id, teamSize, faction, side}, p, time) {
    const pickFaction = () => check(FACTION.includes(faction), 'Choose a faction.');
    const pickSize = () => check(FORMATS.includes(teamSize), 'Choose a battle size.');
    if (action === 'host') {
      pickFaction();
      pickSize();
      check(parties.size < MAX_PARTIES, 'Too many lobbies are open. Try again in a few minutes.', 503);
      limit('party ' + p.name, 10, time, 'Too many lobbies. Try again in a minute.');
      // One lobby per commander.
      for (const g of parties.values()) if (seatOf(g, p)) leaveParty(g, p);
      const g = {id:randomBytes(8).toString('hex'), teamSize, members:[{p, faction, side:0, seen:time}]};
      parties.set(g.id, g);
      return party(g, p, time);
    }
    const g = parties.get(id);
    if (action === 'leave') {
      if (g) leaveParty(g, p);
      return {};
    }
    check(g, 'This lobby has closed. Ask your friend for a new link.', 404);
    if (action === 'join' && !seatOf(g, p)) {
      pickFaction();
      check(g.members.length < 2 * LARGEST, 'This lobby is full.', 409);
      for (const old of parties.values()) if (seatOf(old, p)) leaveParty(old, p);
      // One more friend than the battle has seats for makes it a bigger battle.
      if (g.members.length === 2 * g.teamSize) resize(g, g.teamSize + 1);
      g.members.push({p, faction, side:sideCount(g, 1) < sideCount(g, 0) ? 1 : 0, seen:time});
    }
    const seat = seatOf(g, p), host = g.members[0] === seat;
    check(seat, 'You are no longer in this lobby.', 404);
    if (action === 'arrange' && faction !== undefined) {
      pickFaction();
      seat.faction = faction;
    }
    if (action === 'arrange' && teamSize !== undefined) {
      pickSize();
      check(host, 'Only the host can change the battle size.', 403);
      check(g.members.length <= 2 * teamSize, 'There are too many players for ' + teamSize + 'v' + teamSize + '.', 409);
      resize(g, teamSize);
    }
    if (action === 'arrange' && side !== undefined) {
      check(side === 0 || side === 1, 'Choose a team.');
      check(side === seat.side || sideCount(g, side) < g.teamSize, 'That team is full.', 409);
      seat.side = side;
    }
    if (action === 'launch') {
      check(host, 'Only the host can start the battle.', 403);
      check(g.members.length > 1, 'Wait for your friend to join.', 409);
      seat.seen = time;
      for (const v of g.members) {
        check(!playing.has(v.p), v.p.name + ' is still in a battle.', 409);
        check(time - v.seen < PARTY_AWAY_MS, v.p.name + ' is away.', 409);
      }
      launch(g, time);
    }
    return party(g, p, time);
  }

  function duel(teamSize, players, time, extra) {
    const {faction, opponentFaction} = draw();
    return open({teamSize, faction, opponentFaction, players, humans:[0,3], difficulty:'normal', edge:0, ...extra}, time);
  }
  const accept = ({from,to,teamSize}, time) => duel(teamSize, [from,to], time);

  // How far from their own rating a player will be matched after waiting.
  const reach = waited => waited >= MATCH_ANYONE_MS ? Infinity : MATCH_RANGE + MATCH_WIDEN * waited / 1000;
  // The longest wait picks first and takes the closest rating in range. Two
  // players who just fought each other wait a little for someone new.
  function pair(time) {
    for (const [p, {teamSize, since}] of [...queue].sort((a,b) => a[1].since - b[1].since)) {
      if (!queue.has(p)) continue;
      let best = null, closest = Infinity;
      for (const [v, q] of queue) {
        if (v === p || q.teamSize !== teamSize) continue;
        const waited = time - Math.min(since, q.since);
        const gap = Math.abs(p.stats[teamSize].rating - v.stats[teamSize].rating);
        if (gap > reach(waited) || gap >= closest) continue;
        if ((rivals.get(p) === v || rivals.get(v) === p) && waited < REMATCH_MS) continue;
        best = v;
        closest = gap;
      }
      if (best) duel(teamSize, [p,best], time, {queued:[since, queue.get(best).since]});
    }
  }
  // A matched rival who cancels or never confirms costs the other player
  // nothing: they go back to the queue with the time they already waited.
  function requeue(m, time) {
    m.players.forEach((p, i) => {
      if (i === m.quit || (m.quit === undefined && !m.ready[i]) || time - m.seen[i] >= PRESENCE_MS) return;
      queue.set(p, {teamSize:m.teamSize, since:m.queued[i]});
      presence.set(p, time);
    });
  }

  function open(setup, time) {
    const seats = setup.players.map(() => 0);
    const m = {
      id:randomId(), seed:randomBytes(4).readUInt32LE(), direct, fieldV2:direct, goldV2:direct, ...setup,
      ready:seats.map(() => false), gone:seats.map(() => ''), seen:seats.map(() => time), created:time,
      phase:'waiting', winner:null, reason:'', orders:[], inputs:createInputs(seats.length), counts:[...seats], tick:0, delta:[...seats],
    };
    matches.set(m.id, m);
    for (const p of m.players) {
      playing.set(p, m);
      presence.delete(p);
      queue.delete(p);
      for (const [id, c] of invites) if (c.from === p || c.to === p) invites.delete(id);
    }
    return m;
  }

  // A win against the AI scores like a win against a fixed-rated rival.
  function scoreSolo(m, winner, time) {
    const [p] = m.players, before = p.ai, won = winner === 0;
    const change = Math.round(32 * ((won ? 1 : 0) - 1 / (1 + 10 ** ((AI_TIERS[m.tier].rating - before.rating) / 400))));
    const seconds = Math.round(m.tick / 10);
    const top = won ? Math.max(before.top, m.tier) : before.top;
    const known = before.beaten[m.tier], mask = won ? addRival(known, m.opponentFaction) : known;
    p.ai = {...before, rating:before.rating + change, top, beaten:AI_TIERS.map((_, i) => i === m.tier ? mask || 0 : before.beaten[i] || 0),
      wins:before.wins + won, losses:before.losses + !won,
      best:won && (before.best === null || seconds < before.best) ? seconds : before.best};
    try {
      persist();
      m.delta[0] = change;
      m.first = won && mask !== known;
      m.sweep = m.first && rivalCount(mask) === FACTION.length;
      if (unlockedTier(top) > unlockedTier(before.top)) m.unlocked = AI_TIERS[unlockedTier(top)].name;
      return true;
    } catch (error) {
      p.ai = before;
      console.error('Could not save Castle Strike rankings', error);
      return false;
    }
  }

  function finish(m, winner, reason, time) {
    if (!active(m)) return;
    const unconfirmed = m.phase === 'waiting';
    // Friend battles never touch ratings.
    const rated = winner !== null && !m.party;
    if (rated && m.solo) {
      if (!scoreSolo(m, winner, time)) {
        winner = null;
        reason = 'Rankings unavailable. No rating change.';
      }
    } else if (rated) {
      const index = winner / 3, n = m.teamSize;
      rivals.set(m.players[0], m.players[1]);
      rivals.set(m.players[1], m.players[0]);
      const won = m.players[index].stats[n], lost = m.players[1-index].stats[n];
      const change = Math.round(32 / (1 + 10 ** ((won.rating - lost.rating) / 400)));
      m.players[index].stats[n] = {...won, rating:won.rating + change, wins:won.wins + 1};
      m.players[1-index].stats[n] = {...lost, rating:lost.rating - change, losses:lost.losses + 1};
      try {
        persist();
        m.delta[index] = change;
        m.delta[1-index] = -change;
      } catch (error) {
        m.players[index].stats[n] = won;
        m.players[1-index].stats[n] = lost;
        winner = null;
        reason = 'Rankings unavailable. No rating change.';
        console.error('Could not save Castle Strike rankings', error);
      }
    }
    m.winner = winner;
    m.rating = m.players.map(p => m.party ? null : m.solo ? p.ai.rating : p.stats[m.teamSize].rating);
    m.phase = winner === null ? 'cancelled' : 'finished';
    m.reason = reason;
    m.finished = time;
    m.game = null;
    for (const p of m.players) if (playing.get(p) === m) playing.delete(p);
    if (unconfirmed && m.queued) requeue(m, time);
  }

  // In a friend battle the AI leads the army of a player who drops out while a
  // teammate fights on. The switch is an order, so every client replays it.
  const sideOf = (m, i) => m.humans[i] < 3 ? 0 : 1;
  const present = m => m.players.map((p, i) => i).filter(i => !m.gone[i]);
  function deputize(m, i, on) {
    const seat = m.humans[i], cmd = {type:'deputy', on};
    if (m.game.command(cmd, seat).ok) m.orders.push({tick:m.tick, seat, cmd});
  }
  const hasTeammate = (m, i, time) => !!m.party &&
    present(m).some(j => j !== i && sideOf(m, j) === sideOf(m, i) && time - m.seen[j] < DISCONNECT_MS);

  // Apply an accepted order and keep it for every player's replay.
  function record(m, index, cmd) {
    const result = m.game.command(cmd, m.humans[index]);
    if (result.ok) {
      m.counts[index]++;
      m.orders.push({tick:m.tick, seat:m.humans[index], cmd});
    }
    return result;
  }
  const useInputs = m => deliver(m.inputs, m.tick, (index, cmd) => m.gone[index] || record(m, index, cmd));
  // Stop on the way for duel orders that wait for a certain tick.
  function playTo(m, target) {
    while (m.tick < target && m.game.state.status === 'playing') {
      const next = Math.max(m.tick + 1, Math.min(target, nextInput(m.inputs)));
      m.game.update((next - m.tick) / 10);
      m.tick = matchTick(m.game.state.muster);
      useInputs(m);
    }
  }

  function openGates(m, time, index) {
    m.hold.close(index, time, present(m));
    m.started = m.hold.start;
  }

  function advance(m, time) {
    if (!active(m)) {
      if (time - m.finished >= RETAIN_MS) matches.delete(m.id);
      return;
    }
    if (m.phase === 'waiting') {
      if (time - m.created >= (m.queued ? MATCH_READY_MS : READY_MS)) finish(m, null, 'Ready check expired.', time);
      return;
    }
    const here = present(m), seen = here.map(i => m.seen[i]);
    const drop = Math.min(...seen) + DISCONNECT_MS;
    const end = m.started + GAME_MS;
    const target = Math.floor((Math.min(time, drop, end) - m.started) / 100);
    if (target > m.tick) {
      // A simulation failure in the background timer must not take the other
      // battles down with it, or grant points to either player.
      try { playTo(m, target); }
      catch (error) {
        console.error('Castle Strike battle interrupted', error);
        return finish(m, null, 'Battle interrupted. No rating change.', time);
      }
      m.game.drainAudioEvents();
      const status = m.game.state.status;
      if (status !== 'playing') return finish(m, status === 'victory' ? 0 : 3, 'Castle destroyed.', time);
    }
    if (time >= end) return finish(m, null, 'One-hour time limit reached.', time);
    // Nobody loses points because a restart kept them from coming back.
    if (time >= drop && here.some(i => m.seen[i] + DISCONNECT_MS <= time && m.back?.[i] === false && !hasTeammate(m, i, time))) {
      return finish(m, null, RESTARTED, time);
    }
    if (time >= drop && m.solo) return finish(m, 3, 'Commander disconnected.', time);
    if (time >= drop) {
      // A server/network outage shared by every player must not award a win.
      if (time - Math.max(...seen) >= DISCONNECT_MS - 5000) {
        return finish(m, null, 'Both commanders disconnected.', time);
      }
      const lost = here[seen.indexOf(Math.min(...seen))];
      if (hasTeammate(m, lost, time)) {
        m.gone[lost] = 'away';
        deputize(m, lost, true);
        return advance(m, time);
      }
      finish(m, sideOf(m, lost) ? 0 : 3, 'Commander disconnected.', time);
    }
  }

  function sweep(time) {
    for (const [id, last] of visitors) if (time - last >= VISITOR_MS) visitors.delete(id);
    for (const [key,times] of recent) if (time - times.at(-1) >= 60_000) recent.delete(key);
    for (const [p, last] of presence) if (time - last >= PRESENCE_MS) presence.delete(p);
    for (const p of queue.keys()) if (!presence.has(p)) queue.delete(p);
    for (const [id,c] of invites) if (time - c.created >= INVITE_MS) invites.delete(id);
    for (const m of matches.values()) advance(m, time);
    for (const g of parties.values()) {
      for (const v of g.members) {
        if (playing.has(v.p)) v.seen = time;
        else if (time - v.seen >= PARTY_GONE_MS) leaveParty(g, v.p);
      }
    }
    pair(time);
  }

  // Save everything a restart would otherwise end, and stop answering, so no
  // order is accepted after the save. Players see a short reconnect.
  const suspended = file + '.battles';
  let stopped = false;
  function suspend() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    writeWhole(suspended, {
      version:1, time:now(),
      matches:[...matches.values()].map(({game, hold, base, back, players, ...m}) => ({
        ...m, players:players.map(p => p.hash),
        ...(m.phase === 'playing' && {game:game.serialize(), hold:{start:hold.start, closed:hold.closed}}),
      })),
      parties:[...parties.values()].map(g => ({...g, members:g.members.map(({p, ...v}) => ({...v, p:p.hash}))})),
      queue:[...queue].map(([p, q]) => ({...q, p:p.hash})),
    });
  }
  // The clocks stood still while the server was away.
  function revive() {
    if (!existsSync(suspended)) return;
    try {
      const store = JSON.parse(readFileSync(suspended, 'utf8')), time = now(), gap = time - store.time;
      if (store.version !== 1) throw Error('Unsupported saved battles');
      for (const {game, hold, ...saved} of store.matches) {
        const m = {...saved, players:saved.players.map(hash => sessions.get(hash)), game:null};
        if (!m.players.every(Boolean)) continue;
        m.inputs ??= createInputs(m.players.length);
        for (const key of ['created','started','finished']) if (m[key] !== undefined) m[key] += gap;
        for (const key of ['seen','queued']) m[key] = m[key]?.map(t => t + gap);
        matches.set(m.id, m);
        if (!active(m)) continue;
        m.players.forEach((p, i) => { if (m.gone[i] !== 'left') playing.set(p, m); });
        if (m.phase !== 'playing') continue;
        m.hold = createHold(hold.start + gap - time, m.players, time, hold.closed);
        m.back = m.players.map(() => false);
        // An update can change the rules too much for an old battle.
        try {
          m.game = resume(game);
          // Pages that load the battle from here on start at this point.
          m.base = {game, count:m.orders.length};
        } catch (error) {
          console.error('Could not resume a Castle Strike battle', error);
          finish(m, null, RESTARTED, time);
        }
      }
      for (const g of store.parties) {
        g.members = g.members.map(v => ({...v, p:sessions.get(v.p), seen:v.seen + gap})).filter(v => v.p);
        if (g.members.length) parties.set(g.id, g);
      }
      for (const {p:hash, teamSize, since} of store.queue) {
        const p = sessions.get(hash);
        if (!p) continue;
        queue.set(p, {teamSize, since:since + gap});
        presence.set(p, time);
      }
    } catch (error) {
      // The arena must still open without its old battles.
      console.error('Could not restore Castle Strike battles', error);
    } finally {
      // Use a save once. After a crash it would be out of date.
      rmSync(suspended, {force:true});
    }
  }

  function battle(m, p, {action, cmd, inputs, after = 0, fresh}, time) {
    const index = m?.players.indexOf(p);
    check(index >= 0, 'Battle unavailable.', 404);
    // A page that just loaded the battle can't replay orders given before an
    // update changed the rules. Send it the saved battle instead.
    const base = fresh === true && m.phase === 'playing' ? m.base : undefined;
    if (base) after = base.count;
    check(Number.isInteger(after) && after >= 0 && after <= m.orders.length, 'Invalid order offset.');
    const seat = m.humans[index], left = () => m.gone[index] === 'left';
    if (!left()) {
      m.seen[index] = time;
      if (m.back) m.back[index] = true;
    }
    if (m.gone[index] === 'away' && m.phase === 'playing') {
      m.gone[index] = '';
      deputize(m, index, false);
    }
    if (action === 'ready' && m.phase === 'waiting') {
      m.ready[index] = true;
      if (m.ready.every(Boolean)) {
        const {teamSize,faction,opponentFaction,allies,rivals,seed,humans,difficulty,edge} = m;
        m.game = simulate({frontier:true, direct:m.direct, fieldV2:!!m.fieldV2, goldV2:!!m.goldV2, humans, difficulty, edge, teamSize, faction, opponentFaction, allies, rivals, seed});
        m.phase = 'playing';
        m.hold = createHold(pregame, m.players, time);
        m.started = m.hold.start;
        m.seen.fill(time);
      }
    }
    // The clock starts early once every player has closed the instructions.
    if (action === 'begin' && m.phase === 'playing' && !left()) openGates(m, time, index);
    // A late cancel from the briefing must never forfeit a live match.
    if ((action === 'cancel' || action === 'resign') && m.phase === 'waiting') {
      m.quit = index;
      finish(m, null, 'Battle cancelled.', time);
    }
    if (action === 'resign' && m.phase === 'playing' && !left()) {
      if (hasTeammate(m, index, time)) {
        m.gone[index] = 'left';
        deputize(m, index, true);
        playing.delete(p);
        openGates(m, time);
      } else finish(m, seat < 3 ? 3 : 0, 'Commander resigned.', time);
    }
    if (action === 'order' && active(m)) {
      check(m.phase === 'playing', 'Wait for both commanders.', 409);
      check(!left(), 'You left this battle.', 409);
      check(!m.hold.active(time), 'The battle has not started yet.', 409);
      // Bound replay size without letting one captain eat the other's budget.
      check(m.counts[index] < 12500, 'Order limit reached.', 429);
      validateOrder(cmd);
      const result = record(m, index, cmd);
      check(result.ok, result.message);
    }
    if (action === 'duel' && m.phase === 'playing' && !left()) {
      check(!m.hold.active(time), 'The battle has not started yet.', 409);
      check(m.counts[index] < 12500, 'Order limit reached.', 429);
      check(validInputs(inputs), 'Invalid duel order.');
      for (const v of inputs) validateOrder(v.cmd);
      receive(m.inputs, index, inputs, m.tick);
      useInputs(m);
    }
    const {id,teamSize,faction,opponentFaction,allies,rivals,seed,humans,difficulty,edge,tier,tick} = m;
    // The battle is over for a player who left it, whatever happens next.
    const {phase, winner, reason} = left() ? {phase:'cancelled', winner:null, reason:'You left the battle. The AI leads your army now.'} : m;
    return {
      id, teamSize, seat, opponent:opponentName(m, p), solo:!!m.solo, matched:!!m.queued, friendly:!!m.party, humans, difficulty, edge, tier,
      faction, opponentFaction, allies, rivals, seed, tick, direct:!!m.direct, fieldV2:!!m.fieldV2, goldV2:!!m.goldV2,
      players:m.players.map((v, i) => ({name:v.name, seat:humans[i], ready:m.ready[i]})),
      inputs:inputReport(m.inputs, index),
      phase, ready:m.ready[index], after, orders:m.orders.slice(after), winner, reason,
      delta:m.delta[index], unlocked:m.unlocked ?? null, first:!!m.first, sweep:!!m.sweep, rating:m.party ? null : m.rating?.[index] ?? (m.solo ? p.ai.rating : p.stats[teamSize].rating),
      build, ...(base && phase === 'playing' && {base:base.game}),
      ...(phase === 'playing' && m.hold.report(index, time, m.players.map((v, i) => m.gone[i] ? null : v.name))),
      // Deliver the committed rating and standings together, even for a
      // commander outside the top ten. Keep regular simulation ticks small.
      ...(phase === 'finished' && {me:publicProfile(p), hall:headlines(time)}),
    };
  }

  function dispatch(data, req, res) {
    const {action, name, teamSize, id} = data;
    const token = req.headers.cookie?.match(/(?:^|;\s*)frontier_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const p = token && sessions.get(digest(token));
    const time = now();
    if (['ready','begin','sync','order','duel','resign','cancel'].includes(action)) {
      check(p, 'Create a commander first.', 401);
      const m = matches.get(id);
      if (m) advance(m, time);
      return battle(matches.get(id), p, data, time);
    }
    sweep(time);
    if (action === 'lobby') return lobby(p, time);
    // The menu checks for a commander without joining the lobby.
    if (action === 'me') return {me:p ? publicProfile(p) : null};
    if (action === 'signup') {
      check(!p, 'This browser already has a commander.', 409);
      return lobby(signup(data, req, res, time), time);
    }
    check(p, 'Create a commander first.', 401);
    if (['host','join','party','arrange','launch','leave'].includes(action)) return partyAction(action, data, p, time);
    if (action === 'unqueue') {
      queue.delete(p);
      return lobby(p, time);
    }
    check(!playing.has(p), 'You already have a battle.', 409);
    if (action === 'solo') {
      let running = 0;
      for (const m of matches.values()) if (m.solo && active(m)) running++;
      check(running < MAX_SOLO, 'The arena is full. Try ranked vs AI again in a few minutes.', 503);
      const reach = unlockedTier(p.ai.top), tier = data.tier ?? reach;
      check(Number.isInteger(tier) && tier >= 0 && tier < AI_TIERS.length, 'Choose an AI tier.');
      check(tier <= reach, 'Beat the ' + AI_TIERS[reach].name + ' AI first.', 403);
      limit(p, 6, time, 'Too many battles. Try again in a minute.');
      const {difficulty, edge} = AI_TIERS[tier];
      open({solo:true, tier, teamSize:1, ...drawRival(p, tier), players:[p], humans:[0], difficulty, edge}, time);
    } else if (action === 'queue') {
      check(FORMATS.includes(teamSize), 'Choose a battle size.');
      if (queue.get(p)?.teamSize !== teamSize) {
        limit('queue ' + p.name, 20, time, 'Too many searches. Try again in a minute.');
        queue.set(p, {teamSize, since:time});
        presence.set(p, time);
        pair(time);
      }
    } else if (action === 'challenge') {
      const to = profiles.get(username(name).toLowerCase());
      check(to && presence.has(to), 'Commander unavailable.', 409);
      check(to !== p, 'Choose another commander.');
      check(!playing.has(to), 'That commander is in battle.', 409);
      check(FORMATS.includes(teamSize), 'Choose a battle size.');
      for (const c of invites.values()) {
        check(c.from !== p && !(c.from === to && c.to === p), 'A challenge is already pending.', 409);
      }
      limit(p, 6, time, 'Too many challenges. Try again in a minute.');
      const invitation = randomId();
      invites.set(invitation, {id:invitation, from:p, to, teamSize, created:time});
    } else if (action === 'accept' || action === 'decline') {
      const c = invites.get(id);
      check(c && (c.to === p || (action === 'decline' && c.from === p)), 'Challenge unavailable.', 404);
      if (action === 'decline') invites.delete(id);
      else accept(c, time);
    } else throw new ArenaError(400, 'Unknown action.');
    return lobby(p, time);
  }

  // Admin tools: list, rename, delete and reset commanders. Every change is
  // saved at once; if saving fails, the arena goes back to how it was.
  function snapshot() {
    const saved = [...profiles.values()].map(p => ({p, name:p.name, stats:p.stats, ai:p.ai}));
    return () => {
      profiles.clear();
      sessions.clear();
      for (const {p, name, stats, ai} of saved) Object.assign(p, {name, stats, ai}), register(p);
    };
  }
  function find(name) {
    const p = profiles.get(username(name).toLowerCase());
    check(p, 'No commander named ' + username(name) + '.', 404);
    return p;
  }
  // Cancel the commander's battle and invitations without any rating change.
  function release(p, time) {
    const m = playing.get(p);
    if (m) finish(m, null, 'Battle cancelled by the arena admin. No rating change.', time);
    presence.delete(p);
    queue.delete(p);
    for (const g of parties.values()) if (seatOf(g, p)) leaveParty(g, p);
    for (const [id, c] of invites) if (c.from === p || c.to === p) invites.delete(id);
  }
  function resetStats(p, board) {
    if (board === 'ranked' || board === 'all') p.stats = formats(() => ({rating:START_RATING, wins:0, losses:0}));
    if (board === 'ai' || board === 'all') p.ai = freshAi();
  }
  function roster(time) {
    return {
      commanders:[...profiles.values()].sort((a,b) => a.name.localeCompare(b.name))
        .map(p => ({...publicProfile(p), status:playing.has(p) ? 'in battle' : presence.has(p) ? 'online' : ''})),
      tiers:AI_TIERS.map(({name}) => name),
      ...headlines(time),
    };
  }
  function admin(data, req) {
    const time = now();
    check(adminDigest, 'Not found.', 404);
    const address = (ipHeader && req.headers[ipHeader]) || req.socket.remoteAddress;
    const given = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || '';
    if (!timingSafeEqual(createHash('sha256').update(given).digest(), adminDigest)) {
      limit('admin ' + address, 10, time, 'Too many wrong passwords. Try again in a minute.');
      throw new ArenaError(401, 'Wrong admin password.');
    }
    sweep(time);
    const {action, name, to, board} = data;
    if (action === 'list') return roster(time);
    const undo = snapshot();
    if (action === 'rename') {
      const p = find(name), next = username(to);
      check(/^[A-Za-z0-9_]{2,16}$/.test(next), 'Use 2–16 letters, numbers or underscores.');
      const taken = profiles.get(next.toLowerCase());
      check(!taken || taken === p, 'That username is taken.', 409);
      profiles.delete(p.name.toLowerCase());
      p.name = next;
      profiles.set(next.toLowerCase(), p);
    } else if (action === 'delete') {
      const p = find(name);
      release(p, time);
      profiles.delete(p.name.toLowerCase());
      sessions.delete(p.hash);
    } else if (action === 'reset') {
      check(['ranked','ai','all'].includes(board), 'Choose which stats to reset.');
      const p = find(name);
      release(p, time);
      resetStats(p, board);
    } else if (action === 'resetBoard') {
      check(['ranked','ai'].includes(board), 'Choose a leaderboard.');
      for (const p of profiles.values()) release(p, time), resetStats(p, board);
    } else if (action === 'deleteAll') {
      check(data.confirm === 'DELETE ALL', 'Type DELETE ALL to confirm.');
      for (const p of profiles.values()) release(p, time);
      profiles.clear();
      sessions.clear();
    } else throw new ArenaError(400, 'Unknown action.');
    try { persist(); }
    catch (error) {
      undo();
      console.error('Could not save Castle Strike admin change', error);
      throw new ArenaError(503, 'Could not save. Nothing changed.');
    }
    boardCache = null;
    return roster(time);
  }

  // Anyone may read the headline numbers, including the static site on
  // another origin. It never reads cookies, so it can't reveal who is asking.
  function summary(url) {
    const time = now();
    sweep(time);
    const visitor = url.searchParams.get('visitor');
    if (/^[a-f0-9]{32}$/.test(visitor || '') && (visitors.has(visitor) || visitors.size < MAX_VISITORS)) {
      visitors.set(visitor, time);
    }
    return headlines(time);
  }
  function headlines(time) {
    if (!boardCache || time - boardCache.time > 2000) boardCache = {time, ...standings(BOARD_SIZE)};
    let ranked = 0, solo = 0, friends = 0;
    for (const m of matches.values()) if (m.phase === 'playing') m.solo ? solo++ : m.party ? friends++ : ranked++;
    return {
      online:Math.max(visitors.size, presence.size + playing.size),
      battles:{ranked, ai:solo, friends}, boards:boardCache.boards, ai:boardCache.ai,
    };
  }

  revive();
  const timer = setInterval(() => sweep(now()), 1000).unref();
  async function handler(req, res) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const unavailable = () => {
      res.statusCode = 503;
      res.end(JSON.stringify({error:'Arena temporarily unavailable.'}));
    };
    if (stopped) return unavailable();
    if (req.method === 'GET') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      try { res.end(JSON.stringify(summary(new URL(req.url, 'http://arena')))); }
      catch (error) {
        console.error('Castle Strike arena unavailable', error);
        unavailable();
      }
      return;
    }
    try {
      const data = await readAction(req);
      if (stopped) return unavailable();
      const result = new URL(req.url, 'http://arena').pathname.endsWith('/admin') ? admin(data, req) : dispatch(data, req, res);
      res.end(JSON.stringify(result));
    } catch (error) {
      const known = error instanceof ArenaError;
      if (!known) console.error('Castle Strike arena unavailable', error);
      res.statusCode = known ? error.status : 503;
      res.end(JSON.stringify({error:known ? error.message : 'Arena temporarily unavailable.'}));
    }
  }
  handler.close = () => clearInterval(timer);
  handler.suspend = suspend;
  return handler;
}
