// This profile is local to the viewer. Nothing here is written into a
// simulation, matchmaking request, battle save or replay.
import { ARMIES, FACTION, TROOPS } from './armies.js';
import { LEGEND } from '../src/legends.js';

const KEY='frontier-commander-v1';
const rankSteps=[0,150,360,640,1000];
const cap=1e9;
const integer=(n,max=cap)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:0;
const marks=['Sun Marshal','Warcaller','Grave Warden','Thornkeeper','Stormbringer','Dawnkeeper'];
export const commanderLevel=xp=>1+Math.floor(xp/160);
export const masteryRank=xp=>rankSteps.filter(goal=>xp>=goal).length;
export const nextMastery=xp=>rankSteps[masteryRank(xp)]??null;
export const encounterBonus=({firstClear,emperorFeat,allFactions}={})=>
  (firstClear?50:0)+(emperorFeat?75:0)+(allFactions?100:0);

export const honors=[
  ['victor','Castlebreaker','Win a battle.'],
  ['wall','The Unbroken','Win without losing a tower.'],
  ['healer','Lifebinder','Heal 2,500 health in a single battle.'],
  ['engine','Siege Master','Cast a legendary siege ability.'],
  ['streak','Unstoppable','Win three battles in a row.'],
  ['six','High Marshal','Win with all six factions.'],
  ['sweep','Crown Collector','Defeat every rival in a single tier.'],
  ['emperor','Kingslayer','Defeat an Emperor on the AI ladder.'],
  ['feat','The Undying','Complete an Emperor challenge.'],
].map(([id,name,goal])=>({id,name,goal}));

export const dyes=[
  {id:'base',name:'Original',cloth:'#2964c3',trim:'#f8cb64'},
  {id:'pine',name:'Jade',cloth:'#0d896f',trim:'#bbffce'},
  {id:'iris',name:'Amethyst',cloth:'#8140c4',trim:'#ffbaf6'},
  {id:'sun',name:'Sunfire',cloth:'#dd8b17',trim:'#fff297'},
];
// Columns are banner, castle, troop armor. Each unlock earns an actual
// piece that can mix with the other colors.
const unlocks={banner:[1,2,5,8],castle:[1,3,6,9],armor:[1,4,7,10]};
export function collection(p,slot){
  if(slot==='portrait'){
    return FACTION.flatMap(f=>{
      const rank=masteryRank(p.houses[f].xp),troops=TROOPS[f];
      return [troops[0],troops.find(d=>d.hero),LEGEND[f]].map((d,i)=>({
        id:d.id,name:d.name,faction:f,lock:rank<[1,2,3][i]?ARMIES[f].name+' rank '+(i+1):'',
      }));
    });
  }
  if(slot==='title')return [
    {id:'captain',name:'Captain'},
    ...honors.map(h=>({...h,lock:p.honors.includes(h.id)?'':h.goal})),
    ...FACTION.map((f,i)=>({id:f,name:marks[i],lock:masteryRank(p.houses[f].xp)===5?'':ARMIES[f].name+' rank 5'})),
  ];
  return dyes.map((d,i)=>({...d,lock:commanderLevel(p.xp)<unlocks[slot][i]?'Level '+unlocks[slot][i]:''}));
}
export function equip(p,slot,id){
  if(!Object.hasOwn(p.worn,slot)||!collection(p,slot).some(x=>!x.lock&&x.id===id))return false;
  p.worn[slot]=id;
  return true;
}

export function profile(data){
  const p={xp:integer(data?.xp),streak:integer(data?.streak),best:integer(data?.best),
    houses:{},honors:honors.filter(h=>Array.isArray(data?.honors)&&data.honors.includes(h.id)).map(h=>h.id),
    worn:{portrait:TROOPS.alliance[0].id,title:'captain',armor:'base',castle:'base',banner:'base'}};
  for(const f of FACTION){
    const h=data?.houses?.[f],games=integer(h?.games);
    p.houses[f]={xp:integer(h?.xp),games,wins:integer(h?.wins,games)};
  }
  for(const k of Object.keys(p.worn))if(data?.worn?.[k])equip(p,k,data.worn[k]);
  return p;
}
export function loadProfile(storage){
  try{return profile(JSON.parse((storage??localStorage).getItem(KEY)));}catch{return profile();}
}
export function saveProfile(p,storage){
  try{(storage??localStorage).setItem(KEY,JSON.stringify(p));return true;}catch{return false;}
}

export function earn(p,game,bonus){
  const s=game.state,m=s?.muster;
  if(!m?.frontier||game.practice||m.practice||game.replay||game.friendly||
    !['victory','defeat'].includes(s.status)||game.result?.winner===null||!FACTION.includes(s.faction))return;
  const won=s.status==='victory',h=p.houses[s.faction],record=m.ledger?.rows[0];
  const marches=m.leaders[0].sent;
  // No surrender/idle farming. Require participation on the road, unless
  // the player finished a ladder objective.
  const ranked=!!game.online&&!!game.solo,ladder=ranked||m.campaign!==undefined&&!game.online;
  // The arena remembers beaten rivals, but not the Emperor challenges.
  if(ranked&&p.honors.includes('feat'))bonus={...bonus,emperorFeat:false};
  if(!marches&&!(won&&ladder))return;
  const before=commanderLevel(p.xp),rank=masteryRank(h.xp);
  const extra=won&&ladder?encounterBonus(bonus):0;
  const xp=(won?100:40)+Math.min(40,Math.floor(s.time/60)*2)+extra;
  p.xp=Math.min(cap,p.xp+xp);
  h.xp=Math.min(cap,h.xp+xp);
  h.games++;
  if(won)h.wins++;
  p.streak=won?p.streak+1:0;
  p.best=Math.max(p.best,p.streak);
  const criteria={
    victor:won,wall:won&&s.structures.filter(t=>t.team==='player'&&t.kind==='tower'&&t.hp>0).length===(m.direct?1:4),
    healer:record?.healing>=2500,engine:record?.units[LEGEND[s.faction].id]?.casts?.[0]>0,
    streak:p.streak>=3,six:FACTION.every(f=>p.houses[f].wins>0),
    sweep:won&&ladder&&bonus?.allFactions,emperor:won&&ladder&&(ranked?game.tier:m.campaign)===5,feat:won&&ladder&&bonus?.emperorFeat,
  };
  const awards=honors.filter(h=>criteria[h.id]&&!p.honors.includes(h.id));
  p.honors.push(...awards.map(a=>a.id));
  const level=commanderLevel(p.xp),mastery=masteryRank(h.xp),unlocksNow=[];
  if(mastery>rank){
    const house=ARMIES[s.faction].name;
    if(rank<2&&mastery>=2)unlocksNow.push(house+' hero portrait');
    if(rank<3&&mastery>=3)unlocksNow.push(house+' siege portrait');
    if(mastery===5)unlocksNow.push(marks[FACTION.indexOf(s.faction)]);
  }
  if(level>before)for(const [slot,steps] of Object.entries(unlocks))steps.forEach((v,i)=>{
    if(v>before&&v<=level)unlocksNow.push(dyes[i].name+' '+slot);
  });
  return {xp,extra,level,mastery,levelUp:level>before,rankUp:mastery>rank,
    unlocks:[...unlocksNow,...awards.map(h=>h.name)]};
}
