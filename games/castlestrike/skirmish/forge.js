// One permanent set per commander for this match. The same schedule is used
// by the shop, deployment, replay, and the other five commanders.
export const TECH = [
  {id:'power', name:'Tempered steel', stat:'Attack damage', bonus:6},
  {id:'health', name:'Reinforced mail', stat:'Health', bonus:7},
  {id:'haste', name:'Battle drills', stat:'Attack speed', bonus:4},
];
export const COSTS=[180,280,420,600,820,1080];
export const forgeLevel=forge=>TECH.reduce((n,t)=>n+forge[t.id],0);
export const newForge=()=>({power:0,health:0,haste:0});
export const multiplier=(forge,index)=>1+(forge?.[TECH[index].id]||0)*TECH[index].bonus/100;

// Under Direct Strike rules each Keep level opens two more ranks of a path.
export const forgeBlock=(l,tech)=>l.goldMines!==undefined&&l.forge[tech]>=2*l.keep;
export function nextResearch(l){
  // Cycle through all three paths. Shield lines favor endurance, the clan
  // hits hard first, and the undead drill their swarms.
  const order=l.faction==='alliance'?[1,0,2]:l.faction==='horde'?[0,2,1]:[2,0,1];
  const level=forgeLevel(l.forge);
  if(level>=TECH.length*COSTS.length)return;
  return TECH[order[level%order.length]].id;
}
