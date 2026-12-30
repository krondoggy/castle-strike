import { CARDS, covered, pack, screens } from './armies.js';
import { isDirect, TOWN_BONUS } from './direct.js';
export { FEAST, SANCTUARY } from './armies.js';

// The choice belongs to one commander. Military bonuses are copied to
// deployments. Production bonuses are evaluated when a load is deposited.
export const TRADITIONS={
  alliance:[
    {id:'bastion',name:'Dawn Bastion',icon:'shield',text:'Infantry shielding a Sunwall ally also gain a 55 HP shield for 41s.'},
    {id:'guild',name:'Guild Charter',icon:'hall',text:'Each house adds 1 gold to every miner’s load, up to 4 extra gold.'},
  ],
  horde:[
    {id:'rage',name:'Bloodrage',icon:'axe',text:'Pack Hunt troops gain 4% damage with each basic attack after the first, up to 20%.'},
    {id:'plunder',name:'War Spoils',icon:'chest',text:'Your first 5 troop kills each wave earn 6 gold and 3 lumber each. Summoned victims do not count.'},
  ],
  undead:[
    {id:'feast',name:'Soul Feast',icon:'skull',text:'Soul Harvest heals 50 HP within 8 meters, up from 32 HP within 6 meters.'},
    {id:'tithe',name:'Grave Tithe',icon:'soul',text:'Every 3 of your troops lost from now on add 1 gold per mine delivery, up to 5. Summons do not count.'},
  ],
  grove:[
    {id:'bloom',name:'Twin Bloom',icon:'flower',text:'Wild Bloom heals a second wounded ally within 6 meters for 30 HP.'},
    {id:'roots',name:'Deep Roots',icon:'tree',text:'Woodcutters carry 4 extra lumber. Assign at least two for 2 extra gold per miner’s load.'},
  ],
  storm:[
    {id:'tempest',name:'Forked Current',icon:'bolt',text:'Conduction arcs to two extra foes within 6 meters for 22 magic damage each.'},
    {id:'runeworks',name:'Rune Foundry',icon:'anvil',text:'Each sawmill rank adds 2 gold per miner’s load. Each mine rank adds 2 lumber per woodcutter’s load.'},
  ],
  oath:[
    {id:'sanctuary',name:'Sanctuary',icon:'wings',text:'Last Vow shields up to 3 wounded allies within 7 meters for 70 HP each, lasting 5s.'},
    {id:'pilgrims',name:'Pilgrim Road',icon:'crown',text:'Each hero or Rank III troop in formation adds 1 to both types of load, up to 4. Each troop counts once.'},
  ],
};
export const traditionText=(t,l)=>isDirect(l)&&TOWN_BONUS[t.id]||t.text;
export const tradition=(faction,id)=>id&&TRADITIONS[faction]?.find(t=>t.id===id);
export const RAGE_STEP=.04;
export const rageBonus=hits=>Math.min(5,Math.max(0,hits))*RAGE_STEP;

export function validTradition(l,allowed){
  if(l.goldV2&&l.tradition!==undefined&&l.tradition!==TRADITIONS[l.faction][0].id)return false;
  if(l.tradition!==undefined&&(!allowed||l.keep<2||!tradition(l.faction,l.tradition)))return false;
  const counter=(id,value,max)=>l.tradition===id?
    Number.isInteger(value)&&value>=0&&value<=max:value===undefined;
  return counter('tithe',l.souls,15)&&counter('plunder',l.plunder,5);
}

export function loadBonus(l,job){
  if(isDirect(l))return 0;
  const gold=job==='gold';
  switch(l.tradition){
    case 'guild':return gold?Math.min(4,l.houses):0;
    case 'tithe':return gold?Math.floor(l.souls/3):0;
    case 'roots':{
      if(!gold)return 4;
      let cutters=0;
      for(const p of l.peasants)if(p.job==='lumber'&&++cutters===2)return 2;
      return 0;
    }
    case 'runeworks':return 2*l.industry[gold?'lumber':'gold'];
    case 'pilgrims':{
      let count=0;
      for(const p of l.slots)if(p&&(p.rank===3||CARDS[p.id].hero)&&++count===4)break;
      return count;
    }
    default:return 0;
  }
}

// Only the infantry actually in front of a protected unit benefit. Test
// the same physical lane width as Sunwall, including free placements.
export function marchShield(l,slot){
  const p=l.slots[slot];
  if(covered(l.slots,slot))return 70;
  if(l.tradition!=='bastion'||!p||CARDS[p.id].role!=='frontline')return 0;
  return l.slots.some((q,j)=>q&&['ranged','magic','support','siege'].includes(CARDS[q.id].role)&&screens(l.slots,slot,j))?55:0;
}

export function combatTradition(l,slot){
  const [military]=TRADITIONS[l.faction];
  // Mercenaries follow no crown.
  if(l.tradition!==military.id||CARDS[l.slots[slot]?.id]?.camp)return;
  if(l.tradition==='rage'&&!pack(l.slots,slot))return;
  if(l.tradition==='bastion'&&marchShield(l,slot)!==55)return;
  return military.id;
}

// Use the commander's own formation and investment, never an enemy camp.
export function aiTradition(l,seed){
  const [war,town]=TRADITIONS[l.faction];
  const deployed=l.slots.filter(Boolean);
  const battle=l.faction==='alliance'?l.slots.some((p,j)=>p&&covered(l.slots,j)):
    l.faction==='horde'?l.slots.some((p,j)=>p&&pack(l.slots,j)):
    l.faction==='storm'?deployed.some(p=>CARDS[p.id].role==='magic'):
    l.faction==='grove'?deployed.some(p=>CARDS[p.id].role==='support'):
    l.faction==='undead'?deployed.some(p=>p.id==='skeleton'):!deployed.some(p=>p.rank===3);
  return (seed%3===0||battle&&seed%3===1?war:town).id;
}
