import { AI_TIERS, unlockedTier } from './ai-tiers.js';
import { commandStyle, AI_ORDERS, strategy } from './commanders.js';
import { ARMIES, FACTION, CARDS } from './armies.js';

// Separate from the server ladder. The local save can never grant Elo.
const KEY='frontier-local-crowns-v1';
const RECORDS='frontier-local-duels-v2';
export const RIVALS=['alliance','horde','grove','storm','oath','undead'];
// Every column is one faction, every row a crown. The six original seeds
// are retained for existing saves. The seed fixes the commander's doctrine,
// formation orientation and hero development across retries and replays.
const houses={
  alliance:[
    [1841,'Corin Vale','A watchman’s son who learned to read an army by its footprints.'],
    [1852,'Isla Hart','The last shieldbearer across the ford when the western bank fell.'],
    [1863,'Reeve Sol','His riders took the salt road in a single night.'],
    [1874,'Vesta Grey','The prison mason who built a fortress around her own jailers.'],
    [1881,'Hale Varr','Once a herald, he still knows every regiment by its banner.'],
    [1892,'Aurel Dawn','He swore at his coronation that no bell tower would fall again.'],
  ],
  horde:[
    [1846,'Ketta Flint','She turned a flooded coal pit into the clan’s first foundry.'],
    [1843,'Vorren Ash','He won his spurs outrunning a grass fire on the eastern plain.'],
    [1861,'Reka Thorn','A hunter who lays her snares behind the first rank.'],
    [1872,'Krag Stone','He guarded the ash wells through three winters of siege.'],
    [1887,'Sava Redhand','Her wolf packs hunt on opposite banks of the river.'],
    [1898,'Gorr Coalheart','He forged a cannon from the crowns of twelve defeated chiefs.'],
  ],
  undead:[
    [1847,'Wick','A dead courier still racing to deliver the order to attack.'],
    [1858,'Mora Flint','The undertaker who buried a city and raised its walls anew.'],
    [1860,'Oris Hollow','His oath to guard the crypt outlived his pulse.'],
    [1877,'Nyra Dusk','Her ravens carry the names of every soldier who crossed the vale.'],
    [1888,'Mourn','This silent ferryman has held the far bank for a hundred years.'],
    [1846,'Sevrin Pale','He sold his last heartbeat for a second kingdom beneath the earth.'],
  ],
  grove:[
    [1848,'Fenn Reed','The youngest warden ever trusted with the gate of thorns.'],
    [1853,'Laurel Moss','She can count a marching column by the tremor of a leaf.'],
    [1844,'Orrin Root','The bark of his shield still grows leaves every spring.'],
    [1871,'Briar Vane','Her scouts ride the moonlit paths between enemy fires.'],
    [1886,'Vey Willow','The first living citadel grew from a seed in his pocket.'],
    [1893,'Yara Thistle','The forest has been her eyes since the last great burn.'],
  ],
  storm:[
    [1849,'Brann Coil','An apprentice wirewright who learned to follow the lightning.'],
    [1855,'Edda Gale','Her outriders travel under the cover of thunder.'],
    [1866,'Rusk Volt','He harnessed the waterfalls to power his engines.'],
    [1843,'Skara Voss','She crossed the ice shelf with six riders and returned with a fleet.'],
    [1884,'Gunn Peak','His mountain guard stood fast when the pass broke apart.'],
    [1895,'Ragna Sky','They crowned her on a sinking ship. The sea gave it back.'],
  ],
  oath:[
    [1856,'Thom Bell','A novice who held the abbey doors until the refugees were inside.'],
    [1857,'Aven White','Her order keeps a written account of every battle lost.'],
    [1867,'Galen Torch','His vanguard once broke a siege before the morning bell.'],
    [1878,'Cera Light','The pilgrim roads became siege roads under her rule.'],
    [1845,'Iona Veil','She learned the enemy’s drills as a captive in the eastern camp.'],
    [1896,'Seren Gold','Each knight in her guard carries a splinter of the first altar.'],
  ],
};
const trials={
  alliance:['Win with your tower standing.',s=>s.structures.filter(b=>b.team==='player'&&b.kind==='tower'&&b.hp>0).length>=(s.muster.direct?1:2)],
  horde:['Win within 20 minutes.',s=>s.time<BRIDGE_GUNS/10],
  undead:['Win after casting a hero ultimate.',s=>s.muster.ledger.rows[0].ultimates>0],
  grove:['Win with at least 2,000 healing.',s=>s.muster.ledger.rows[0].healing>=2000],
  storm:['Win after a legendary siege special.',s=>Object.entries(s.muster.ledger.rows[0].units).some(([id,r])=>CARDS[id]?.legendary&&r.casts?.[0]>0)],
  oath:['Win with your castle above half health.',s=>s.structures.some(b=>b.kind==='castle'&&b.team==='player'&&b.hp>b.maxHp/2)],
};
export function encounter(tier,house=RIVALS[tier]){
  if(!Number.isInteger(tier)||!AI_TIERS[tier]||!FACTION.includes(house))throw Error('Unknown challenger.');
  const [seed,name,lore]=houses[house][tier];
  return {tier,house,seed,name,lore,key:tier+'/'+house,trial:tier===5?trials[house][0]:null,
    style:commandStyle({muster:{seed}},3)};
}
// The ranked ladder keeps one number per tier for each commander, with a bit
// for each rival beaten. Never reorder FACTION, or old records would move.
const rivalBit=house=>1<<FACTION.indexOf(house);
export const rivalBeaten=(mask,house)=>!!((mask||0)&rivalBit(house));
export const addRival=(mask,house)=>(mask||0)|rivalBit(house);
export const rivalCount=mask=>FACTION.filter(f=>rivalBeaten(mask,f)).length;
export const sameDoctrine=(seed,rival)=>commandStyle({muster:{seed}},3)===rival.style;
export const trialMet=(s,tier)=>tier===5&&s.status==='victory'&&trials[s.enemyFaction][1](s);
export function emperorFeat(s){
  return s.muster.campaign===5&&s.status==='victory'&&validChallenge(s)&&trials[s.enemyFaction][1](s);
}
export function localProgress(storage){
  try{
    const v=JSON.parse((storage??localStorage).getItem(KEY));
    if(Number.isInteger(v)&&v>=0&&v<AI_TIERS.length)return v;
  }catch{}
  return -1;
}
export function challengeOptions(faction,tier,top,house=RIVALS[tier]){
  if(!Number.isInteger(tier)||tier<0||tier>unlockedTier(top))throw Error('Win the previous battle first.');
  const {seed}=encounter(tier,house);
  const {difficulty,edge}=AI_TIERS[tier];
  return {faction,teamSize:1,frontier:true,opponentFaction:house,difficulty,edge,seed,direct:true};
}
export function validChallenge(s){
  const m=s.muster,i=m.campaign;
  if(i===undefined)return true;
  const t=AI_TIERS[i];
  return !!(Number.isInteger(i)&&t&&m.frontier&&m.teamSize===1&&m.humans.length===1&&
    FACTION.includes(s.enemyFaction)&&m.seed===houses[s.enemyFaction][i][0]&&s.difficulty===t.difficulty&&(m.edge||0)===t.edge);
}
export function awardCrown(s,top,storage){
  const i=s.muster.campaign;
  if(i===undefined||!validChallenge(s)||s.status!=='victory'||i!==top+1)return {top};
  try{
    const db=storage??localStorage;
    db.setItem(KEY,JSON.stringify(Math.max(i,localProgress(db))));
    return {top:i,unlocked:AI_TIERS[i+1]?.name||'Champion'};
  }catch{return {top:i,temporary:true,unlocked:AI_TIERS[i+1]?.name||'Champion'};}
}
const count=value=>Number.isSafeInteger(value)&&value>0?value:0;
export const cleared=(book,tier)=>FACTION.reduce((n,f)=>n+Number(!!book.entries[tier+'/'+f]?.wins),0);
export function duelRecords(storage){
  let raw;
  try{raw=JSON.parse((storage??localStorage).getItem(RECORDS));}catch{}
  const legacy=localProgress(storage);
  const book={entries:{},top:-1,streak:count(raw?.streak),bestStreak:count(raw?.bestStreak)};
  // Read only the known 36 keys and reconstruct progress in order. A
  // pre-expansion crown records a win over its original opponent. Its
  // time stays blank because the earlier version never measured it.
  for(let tier=0;tier<AI_TIERS.length;tier++){
    for(const house of FACTION){
      const key=tier+'/'+house,entry=raw?.entries?.[key];
      const wins=count(entry?.wins),losses=count(entry?.losses);
      if(wins||losses)book.entries[key]={wins,losses,
        best:wins&&Number.isFinite(entry.best)&&entry.best>0?entry.best:null,
        feat:!!wins&&tier===5&&entry.feat===true};
    }
    if(!cleared(book,tier)){
      if(tier>legacy)break;
      book.entries[tier+'/'+RIVALS[tier]]={wins:1,losses:0,best:null,feat:false};
    }
    book.top=tier;
  }
  return book;
}
// One small, bounded record per rival. Replays can improve the time
// and complete an Emperor feat, but each bonus is earned only once.
export function recordDuel(s,book,storage){
  const tier=s.muster.campaign,won=s.status==='victory';
  if(tier===undefined||!validChallenge(s)||tier>unlockedTier(book.top)||(!won&&s.status!=='defeat'))return null;
  const {key}=encounter(tier,s.enemyFaction);
  const entry=book.entries[key]??={wins:0,losses:0,best:null,feat:false};
  const firstClear=won&&!entry.wins,feat=!entry.feat&&emperorFeat(s);
  const personalBest=won&&s.time>0&&(!entry.best||s.time<entry.best);
  if(won){
    entry.wins++;
    if(personalBest)entry.best=s.time;
    if(feat)entry.feat=true;
    book.streak++;
    book.bestStreak=Math.max(book.bestStreak,book.streak);
  }else{
    entry.losses++;
    book.streak=0;
  }
  const allFactions=firstClear&&cleared(book,tier)===FACTION.length;
  const promotion=awardCrown(s,book.top,storage);
  book.top=promotion.top;
  try{
    const {entries,streak,bestStreak}=book;
    (storage??localStorage).setItem(RECORDS,JSON.stringify({entries,streak,bestStreak}));
    delete book.temporary;
  }catch{book.temporary=true;}
  return {firstClear,emperorFeat:feat,allFactions,personalBest,unlocked:promotion.unlocked};
}
export const WAVE=350; // tenths of a second per opposing pair
// New battles send the first wave after 30 seconds. Later waves keep the full
// interval. Saves and replays without the flag keep their first 35 seconds.
export const QUICK_START=50;
const head=m=>m.quickStart?QUICK_START:0;
export const waveAt=(m,wave)=>wave*WAVE-head(m);
export const waveOf=(m,tick=m.tick)=>Math.floor((tick+head(m))/WAVE);
export const ticksToWave=m=>WAVE-(m.tick+head(m))%WAVE;
export const BRIDGE_GUNS=20*60*10;
// Direct Strike battles are decided by the armies. The guns only end a
// stalemate that would otherwise never stop.
export const gunsAt=m=>m.direct?30*60*10:BRIDGE_GUNS;
// The guns use the same owner and payday as bridge income. Contested
// ground or an enemy stepping onto an owned bridge cancels the shot.
export function bombard(s,owner,hurt,effect){
  if(!owner)return;
  const team=owner>0?'player':'enemy';
  let target;
  for(const b of s.structures){
    if(b.team===team||b.hp<=0)continue;
    if(!target||Math.abs(b.x)<Math.abs(target.x)||Math.abs(b.x)===Math.abs(target.x)&&b.hp<target.hp)target=b;
  }
  if(!target)return;
  const amount=target.maxHp*(target.kind==='castle'?.08:.2);
  effect('explosion',{team,x:target.x,z:target.z},target,.65,undefined,{phase:'impact',semanticKind:'siege',radius:4});
  hurt(target,amount,team,'siege',null,true);
}
export const orderDuration=m=>m.teamSize*WAVE;
export function validRequest(m,i){
  const r=m.leaders[i].request;
  return r===undefined||!!(r&&m.frontier&&m.humans.length===1&&i>0&&i<m.teamSize&&
    typeof r.id==='string'&&Object.hasOwn(AI_ORDERS,r.id)&&Number.isInteger(r.until)&&r.until>m.tick&&r.until<=m.tick+orderDuration(m));
}
export function requestAlly(s,i,{seat,id}){
  const m=s.muster;
  if(i!==0||m.humans.length!==1||!Number.isInteger(seat)||seat<1||seat>=m.teamSize||
    typeof id!=='string'||(id!=='auto'&&!Object.hasOwn(AI_ORDERS,id)))return {ok:false,message:'Choose a friendly commander and an order.'};
  const ally=m.leaders[seat];
  if(id==='auto')delete ally.request;
  else ally.request={id,until:m.tick+orderDuration(m)};
  return {ok:true,message:strategy(s,seat).detail};
}
export function opponentText(tier,house){
  const foe=encounter(tier,house);
  return foe.name+' · '+ARMIES[foe.house].name+' '+foe.style.name;
}
