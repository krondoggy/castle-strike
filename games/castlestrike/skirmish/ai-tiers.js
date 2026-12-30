// Ranked vs AI opponents. Every commander starts at the Squire, and beating
// the highest unlocked tier opens the next one. Each tier counts as a rival
// of its own rating, so a win against a stronger AI is worth more. edge
// speeds up the AI's decisions and picks its row in GROWTH.
// To add a harder AI, append a tier here, an edge in the tables below if it needs one, and
// its six named rivals in campaign.js. Saved progress stays valid.
export const AI_TIERS = [
  {name:'Squire',    difficulty:'normal', edge:0, rating:850,  blurb:'Reacts to troops on the field.'},
  {name:'Knight',    difficulty:'hard',   edge:0, rating:1000, blurb:'Grows steadily and recruits counters to your last march.'},
  {name:'Warlord',   difficulty:'hard',   edge:1, rating:1150, blurb:'Expands quickly and spreads out against splash damage.'},
  {name:'Tyrant',    difficulty:'hard',   edge:2, rating:1300, blurb:'Expands hard, scouts every rival and hunts siege engines.'},
  {name:'Conqueror', difficulty:'hard',   edge:3, rating:1450, blurb:'Builds a huge economy and times purchases to the march.'},
  {name:'Emperor',   difficulty:'hard',   edge:4, rating:1600, blurb:'Grows at full speed and sends siege to your weaker towers.'},
];
// Bot decision delay in ticks for each edge level, and the gold bonus it had
// before the sharp AI. Older saves and replays still use the bonus.
export const EDGE_THINK = [8, 6, 5, 4, 3];
export const EDGE_INCOME = [0, .1, .2, .3, .4];
// Direct Strike rules give every commander the same flat income, so a stronger
// AI cannot simply hire faster. It builds gold mines sooner, wastes less gold
// and, from the Knight up, earns this share of extra gold.
export const DIRECT_BONUS = [.1, .2, .3, .4, .5];
// Most heroes each bot hires. The first hard entry is the Knight.
export const DIRECT_HEROES = {easy:1, normal:2, hard:[2, 3, 3, 3, 3]};
// mines: how many it builds. army: troops it wants before each mine.
export const DIRECT_PLAN = {
  easy:{mines:2, army:4}, normal:{mines:2, army:4},
  hard:[{mines:4, army:2}, {mines:4, army:1.5}, {mines:4, army:1.5}, {mines:4, army:1}, {mines:4, army:1}],
};
// How each AI level runs its economy in battles with the sharp AI. Growth
// compounds: a miner repays its hire in about two waves, so the commander who
// keeps hiring early fields several times the army later. This, not free
// gold, is what separates the tiers. The first row is the Knight.
// hire: workers wanted per wave. cap: most workers. guard: the army it keeps
// while growing, as a share of the last march it scouted. A higher guard
// slows growth more than it helps, because early walls hold.
// Once live, changing a row breaks replays recorded with it. Add a new flag.
export const GROWTH = [
  {hire:.7, cap:12, guard:.45},
  {hire:1.45, cap:21, guard:.5},
  {hire:2.3, cap:30, guard:.5},
  {hire:3.2, cap:36, guard:.4},
  {hire:4.5, cap:42, guard:.4},
];
// top is the strongest tier a commander has beaten, or -1 for none.
export const unlockedTier = top => Math.min(Math.max(top, -1) + 1, AI_TIERS.length - 1);
