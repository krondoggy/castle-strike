// Ranked vs AI opponents. Every commander starts at the Squire, and beating
// the highest unlocked tier opens the next one. Each tier counts as a rival
// of its own rating, so a win against a stronger AI is worth more. edge
// speeds up the AI's decisions and adds income.
// To add a harder AI, append a tier here, an edge below if it needs one, and
// its six named rivals in campaign.js. Saved progress stays valid.
export const AI_TIERS = [
  {name:'Squire',    difficulty:'normal', edge:0, rating:850,  blurb:'Reacts to troops on the field.'},
  {name:'Knight',    difficulty:'hard',   edge:0, rating:1000, blurb:'Studies your last march and recruits counters.'},
  {name:'Warlord',   difficulty:'hard',   edge:1, rating:1150, blurb:'Spreads out against splash damage. +10% gold.'},
  {name:'Tyrant',    difficulty:'hard',   edge:2, rating:1300, blurb:'Scouts every rival and hunts siege engines. +20% gold.'},
  {name:'Conqueror', difficulty:'hard',   edge:3, rating:1450, blurb:'Times purchases around the next march. +30% gold.'},
  {name:'Emperor',   difficulty:'hard',   edge:4, rating:1600, blurb:'Sends siege toward your weaker towers. +40% gold.'},
];
// Bot decision delay in ticks, and gold income bonus, for each edge level.
export const EDGE_THINK = [8, 6, 5, 4, 3];
export const EDGE_INCOME = [0, .1, .2, .3, .4];
// top is the strongest tier a commander has beaten, or -1 for none.
export const unlockedTier = top => Math.min(Math.max(top, -1) + 1, AI_TIERS.length - 1);
