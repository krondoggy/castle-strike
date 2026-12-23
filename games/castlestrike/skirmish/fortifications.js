// A team's castle and outer works are shared. The buyer pays from their
// own purse. Every commander benefits, and the same upgrade is sold once.
export const WORKS={
  reinforced:{name:'Iron plating',tier:2,gold:220,lumber:65,kind:'gate',
    text:'Standing gates gain 35% more health and resist 15% of incoming damage.'},
  archers:{name:'Wall archers',tier:2,gold:260,lumber:45,kind:'gate',
    text:'Four archers fire from each intact wall every 3s. They target siege engines first.'},
  battery:{name:'Counterbattery',tier:3,gold:320,lumber:65,kind:'tower',
    text:'Towers target siege engines up to 19 m away and deal 60% extra damage against them.'},
  specialized:{name:'Tower magic',tier:3,gold:360,lumber:85,kind:'tower'},
};
export const newForts=()=>({player:{tier:1},enemy:{tier:1}});

// Used both for a fresh layout and for reconstructing the expected values
// against which the engine validates a save. Never restore a ruined building.
export function fitDefenses(structures,forts){
  if(!forts)return structures;
  for(const b of structures){
    const fort=forts[b.team];
    if(!fort)continue;
    const old=b.maxHp;
    if(b.kind==='castle')b.maxHp+=1000*(fort.tier-(b.tier||1));
    if(b.kind==='gate'&&fort.reinforced&&!b.reinforced)b.maxHp=Math.round(old*1.35);
    if(b.hp>0)b.hp+=b.maxHp-old;
    b.tier=fort.tier;
    for(const [id,work] of Object.entries(WORKS))if(work.kind===b.kind)b[id]=!!fort[id];
  }
  return structures;
}

export function validForts(s){
  const m=s.muster;
  if(m.strongholds===undefined)return m.forts===undefined&&s.structures.every(b=>
    b.tier===undefined&&Object.keys(WORKS).every(key=>b[key]===undefined));
  if(m.strongholds!==true||!m.gates||!m.forts)return false;
  for(const [i,team] of ['player','enemy'].entries()){
    const f=m.forts[team];
    if(!f||![1,2,3].includes(f.tier)||!m.leaders.slice(i*3,i*3+m.teamSize).some(l=>l.keep>=f.tier))return false;
    for(const id of Object.keys(f))if(id!=='tier'&&(!Object.hasOwn(WORKS,id)||f[id]!==true||f.tier<WORKS[id].tier))return false;
    for(const b of s.structures)if(b.team===team){
      if(b.tier!==f.tier)return false;
      for(const [id,work] of Object.entries(WORKS))if(b[id]!== (b.kind===work.kind?!!f[id]:undefined))return false;
    }
  }
  return true;
}

export function improveCastle(s,team,tier){
  const f=s.muster.forts?.[team];
  if(!f||tier<=f.tier)return;
  f.tier=tier;
  fitDefenses(s.structures,s.muster.forts);
}

export function fortify(s,i,id,pay,budget){
  const team=i<3?'player':'enemy',m=s.muster,l=m.leaders[i];
  const work=typeof id==='string'&&Object.hasOwn(WORKS,id)&&WORKS[id];
  const no=message=>({ok:false,message});
  if(!work||!m.strongholds)return no('Select a defense.');
  if(m.forts[team][id])return no('Your team has already built this.');
  if(l.keep<work.tier)return no('Requires Keep '+(work.tier===2?'II':'III')+'.');
  if(!s.structures.some(b=>b.team===team&&b.kind===work.kind&&b.hp>0))return no('No remaining '+work.kind+'s.');
  if(budget<work.gold)return no('Need '+(work.gold-budget)+' more gold.');
  if(l.lumber<work.lumber)return no('Need '+(work.lumber-l.lumber)+' more lumber.');
  pay(work.gold);l.lumber-=work.lumber;
  m.forts[team][id]=true;
  m.forts[team].tier=Math.max(m.forts[team].tier,l.keep);
  fitDefenses(s.structures,m.forts);
  return {ok:true,message:work.name+' · Built for the whole team'};
}
