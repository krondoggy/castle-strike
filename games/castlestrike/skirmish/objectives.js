import { WAVE, waveAt, waveOf, ticksToWave } from './campaign.js';
import { assignedFlank } from './board.js';
import { TROOPS } from './armies.js';
import { ESCORTS, canRefit } from './siege-workshop.js';
export { assignedFlank };

export const OBJECTIVES={
  shrine:{name:'Ancient Shrine',reward:'+10% attack damage for the next 3 waves'},
  camp:{name:'Mercenary Camp',reward:'Two mercenaries join the push',health:620},
  outpost:{name:'Siege Outpost',reward:'A free siege engine joins the push'},
  titan:{name:'Ancient Titan',reward:'The Titan marches for your team',health:2400},
  mine:{name:'Abandoned Mine',reward:'+6 gold per commander every 10s for 1 minute'},
};
export const PRIZE_NAMES={camp:'Mercenary',outpost:'Outpost artillery',titan:'Ancient Titan'};
const prizes={
  camp:{count:2,troop:{maxHp:560,armor:4,range:1.8,damage:35,attackSpeed:1.55,speed:2.7,lifespan:55}},
  outpost:{count:1,troop:{maxHp:490,armor:2,range:16,damage:98,attackSpeed:3.4,speed:2.35,lifespan:60}},
  titan:{count:1,troop:{maxHp:2100,armor:6,range:2.65,damage:112,attackSpeed:2.1,speed:2.25,lifespan:65}},
};
// New battles have no mercenary camp. The mine takes its wave so the Outpost
// and Titan keep theirs. Older saves and replays finish the original cycle.
const rotation=['shrine','mine','outpost','titan'];
const campRotation=['shrine','camp','outpost','titan','mine'];
const kindAt=(m,n)=>{const cycle=m.noCamps?rotation:campRotation;return cycle[n%cycle.length];};
const lane=(wave)=>wave===10?0:wave>=15&&wave%10===5?(wave-5)/10:-1;
const close=(m,wave)=>waveAt(m,wave+2)-60;
// A march takes about a horn to reach the bridge. Even in 1v1 the notice
// must come before the launch of the wave that will arrive at activation.
const lead=m=>Math.max(2,m.teamSize);
const flank=n=>n%2?'south':'north';
const sign=team=>team==='player'?1:-1;
const dist=(u,o)=>Math.hypot(u.x,u.z-o.z);
const last=m=>m.objectiveHistory?.at(-1);

// No extra clock, RNG or player commands. A contender has one complete
// commander rotation of notice. The results banner clears before the next.
export function scheduleObjective(s){
  const m=s.muster,t=m.tick,o=m.objective;
  if(o&&t>=o.ends){
    if(o.phase==='warning'){o.phase='active';o.ends=close(m,o.wave);}
    else if(o.phase==='active')finish(m,o,'draw');
    else delete m.objective;
  }
  if(ticksToWave(m)!==WAVE)return;
  const wave=waveOf(m)+lead(m),n=lane(wave);
  if(n<0)return;
  const kind=kindAt(m,n);
  m.objective={kind,wave,side:flank(n),x:0,z:n%2?11:-11,radius:3.8,
    phase:'warning',ends:waveAt(m,wave),progress:0,contested:false,
    ...(OBJECTIVES[kind].health?{hp:1,playerDamage:0,enemyDamage:0}:{})};
}

export function shrineBoost(m,team,wave){
  const event=last(m);
  return event?.kind==='shrine'&&event.winner===team&&wave>waveOf(m,event.at)&&wave<=waveOf(m,event.at)+3;
}
export function mineIncome(m,team){
  const e=last(m);
  return e?.kind==='mine'&&e.winner===team&&m.tick>e.at&&m.tick<=e.at+600?6:0;
}

// Only a unit's immutable deployment file decides its assignment. Keep the
// center moving if the nearest enemy is busy taking a distant flank.
export function routeFlanks(context,targets,o){
  if(o.phase!=='active'&&!(o.phase==='warning'&&o.ends-context.state.muster.tick<=95))return;
  for(const u of context.units){
    if(u.hp<=0||u.summonedBy)continue;
    const dir=sign(u.team),forward=dir*u.x;
    if(forward< -22||forward>21)continue;
    const target=targets.get(u.id);
    if(!target)continue;
    if(!assignedFlank(u.rankZ,o)){
      if(!target.kind&&dist(target,o)<o.radius+1.5&&Math.abs(target.z-u.rankZ)>5&&
          Math.hypot(target.x-u.x,target.z-u.z)>u.range+.45)
        context.march.set(u.id,{x:u.x+dir*.6,z:u.rankZ,pace:2.15});
      continue;
    }
    // Units that have already passed the site never double back.
    if(forward>o.radius)continue;
    const inside=dist(u,o)<=o.radius;
    // A direct interception is still a fight. Don't drag the whole flank
    // into the other files to chase a ranged unit on the opposite shore.
    if(!target.kind&&Math.abs(target.z-u.z)<3.6&&Math.hypot(target.x-u.x,target.z-u.z)<3.5&&
        (!inside||dist(target,o)<o.radius))continue;
    const offset=(Math.abs(u.rankZ)-8)*.55;
    const z=o.z+Math.sign(o.z)*offset;
    const depth=Math.min(2.5,u.range>4?2.35:1);
    context.march.set(u.id,{x:Math.max(-depth,forward)*dir,z,pace:2.15});
  }
}

function finish(m,o,winner){
  o.winner=winner;
  o.phase=winner==='draw'?'expired':'won';
  o.ends=m.tick+60;
  o.contested=false;
  const event={kind:o.kind,wave:o.wave,side:o.side,winner,at:m.tick};
  if(prizes[o.kind]&&winner!=='draw')event.remaining=prizes[o.kind].count;
  (m.objectiveHistory??=[]).push(event);
}
function prizeUnit(m,kind,team){
  const faction=m.leaders[team==='player'?0:3].faction;
  return kind==='outpost'?TROOPS[faction].find(d=>canRefit(d.id)).id:ESCORTS[faction];
}
// The allied castle sponsors reinforcements. Use the normal spawn and
// ownership path, including the population ceiling and summons ledger.
function reinforce(m,e,tools){
  const team=e.winner,kind=e.kind,dir=sign(team);
  const z=e.side==='north'?-11:11;
  while(e.remaining>0){
    const unit=tools.spawn(prizeUnit(m,kind,team),team,-dir*2.8,z+(kind==='camp'?(e.remaining===2?-1:1):0),team+'-castle');
    if(!unit)return;
    const stats=prizes[kind].troop;
    Object.assign(unit,stats,{hp:stats.maxHp,prize:kind,prizeWave:e.wave});
    tools.effect('rally',unit,unit,.8);
    e.remaining--;
  }
}

// A real unit attack takes priority. A free swing goes to the neutral
// defenders, spending the same cooldown as an ordinary combat attack.
function fight(s,o,units,tools){
  const health=OBJECTIVES[o.kind].health;
  for(const u of units){
    if(u.stunTime>0||u.castAt||u.nextAttackAt>s.time+.00001||dist(u,o)>u.range+.95)continue;
    const melee=u.range<=3;
    const amount=Math.max(1,Math.round(u.damage*(u.curseTime>0?.7:1)));
    o[u.team+'Damage']+=amount;
    u.attackFlash=1;
    u.action='attack';
    u.heading=Math.atan2(-u.x,o.z-u.z);
    u.cooldown=tools.period(u);
    u.nextAttackAt=s.time+u.cooldown;
    u.attackPose={id:tools.id('attack'),targetId:null,kind:melee?'melee':'arrow',
      startedAt:s.time,releaseAt:s.time+.12,recoveryAt:s.time+.48};
    tools.effect(melee?'slash':'arrow',u,o,.32,undefined,{phase:'release',impactAt:s.time+.25});
  }
  // Resolve a whole tick together, including simultaneous killing blows.
  o.hp=Math.max(0,1-(o.playerDamage+o.enemyDamage)/health);
  o.progress=Math.max(-1,Math.min(1,(o.playerDamage-o.enemyDamage)/health));
  if(o.hp===0){
    finish(s.muster,o,o.progress===0?'draw':o.progress>0?'player':'enemy');
    return;
  }
  if(s.muster.tick%25||!units.length)return;
  const titan=o.kind==='titan';
  const guardian={id:'neutral-'+o.kind,neutral:true,kind:'guardian',x:0,z:o.z};
  // Strike both parties at once. No commander gets credit for a guardian kill.
  for(const team of ['player','enemy']){
    const victims=units.filter(u=>u.team===team).sort((a,b)=>dist(a,o)-dist(b,o)||a.slot-b.slot);
    for(const u of victims.slice(0,titan?3:1)){
      tools.hurt(u,titan?74:36,null,'normal',guardian);
      tools.effect(titan?'explosion':'arrow',guardian,u,.45,undefined,{team:u.team});
    }
  }
}

export function resolveObjective(s,tools){
  const m=s.muster,o=m.objective;
  if(o?.phase==='active'){
    const units=[];
    let west=0,east=0,westPresent=false,eastPresent=false;
    for(const u of s.units){
      if(u.hp<=0||Math.abs(u.x)>o.radius||dist(u,o)>o.radius)continue;
      if(u.team==='player')westPresent=true;else eastPresent=true;
      if(u.summonedBy||!assignedFlank(u.rankZ,o))continue;
      units.push(u);
      if(u.team==='player')west++;else east++;
    }
    o.contested=westPresent&&eastPresent;
    if(OBJECTIVES[o.kind].health)fight(s,o,units,tools);
    else if(!o.contested&&(west||east)){
      // A single body takes eight seconds. Additional troops help, up to four.
      const delta=(west?1:-1)*(3+Math.min(west+east,4));
      const points=Math.round(o.progress*320)+delta;
      o.progress=Math.max(-1,Math.min(1,points/320));
      if(Math.abs(o.progress)===1)finish(m,o,o.progress>0?'player':'enemy');
    }
    if(o.phase==='won')tools.effect('rally',{x:0,z:o.z,team:o.winner},o,1.2);
  }
  const e=last(m);
  if(e?.remaining&&(m.tick===e.at||m.tick%10===0))reinforce(m,e,tools);
}

const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
function scheduled(m,o){
  const n=lane(o?.wave);
  return Number.isInteger(o?.wave)&&n>=0&&o.kind===kindAt(m,n)&&o.side===flank(n);
}
export function validObjectives(s){
  const m=s.muster,o=m.objective,t=m.tick,history=m.objectiveHistory??[];
  if(m.objectives!==undefined&&(m.objectives!==true||!m.strongholds))return false;
  if(m.noCamps!==undefined&&(m.noCamps!==true||!m.objectives))return false;
  if(!m.objectives||m.practice)return o===undefined&&m.objectiveHistory===undefined&&
    s.units.every(u=>u.prize===undefined&&u.prizeWave===undefined&&u.blessed===undefined);
  if(!Array.isArray(history)||history.length>Math.floor(waveOf(m)/5))return false;
  let prev=0;
  const rewards=new Map();
  for(const e of history){
    if(!scheduled(m,e)||e.wave<=prev||!['player','enemy','draw'].includes(e.winner)||
       !integer(e.at,waveAt(m,e.wave),Math.min(t,close(m,e.wave))))return false;
    prev=e.wave;
    if(prizes[e.kind]&&e.winner!=='draw'){
      if(!integer(e.remaining,0,prizes[e.kind].count))return false;
      rewards.set(e.wave,prizes[e.kind].count-e.remaining);
    }else if(e.remaining!==undefined)return false;
  }
  if(o!==undefined){
    if(!scheduled(m,o)||o.x!==0||o.z!==(o.side==='north'?-11:11)||o.radius!==3.8||
      typeof o.contested!=='boolean'||!Number.isFinite(o.progress)||Math.abs(o.progress)>1)return false;
    const start=waveAt(m,o.wave),health=OBJECTIVES[o.kind].health;
    if(health){
      if(!integer(o.playerDamage,0,1000000)||!integer(o.enemyDamage,0,1000000)||
         o.hp!==Math.max(0,1-(o.playerDamage+o.enemyDamage)/health)||
         o.progress!==Math.max(-1,Math.min(1,(o.playerDamage-o.enemyDamage)/health)))return false;
    }else if(o.hp!==undefined||o.playerDamage!==undefined||o.enemyDamage!==undefined||
        !Number.isInteger(o.progress*320))return false;
    if(o.phase==='warning'){
      if(o.ends!==start||t<start-lead(m)*WAVE||t>=start||o.contested||o.progress!==0||
         o.winner!==undefined||o.wave<=prev||health&&o.hp!==1)return false;
    }else if(o.phase==='active'){
      if(o.ends!==close(m,o.wave)||t<start||t>=o.ends||o.winner!==undefined||o.wave<=prev||
        Math.abs(o.progress)>=1||o.hp===0)return false;
    }else{
      const e=last(m);
      if(!e||e.wave!==o.wave||o.winner!==e.winner||o.ends!==e.at+60||t>=o.ends||o.contested||
         o.phase!==(e.winner==='draw'?'expired':'won'))return false;
      if(o.phase==='won'&&(sign(o.winner)*o.progress<=0||(health?o.hp!==0:Math.abs(o.progress)!==1)))return false;
    }
  }
  for(const u of s.units){
    if(u.blessed!==undefined&&(!integer(u.blessed,1,s.wave)||u.summonedBy||
       !history.some(e=>e.kind==='shrine'&&e.winner===u.team&&integer(u.blessed,waveOf(m,e.at)+1,waveOf(m,e.at)+3))))return false;
    if(u.prize===undefined){if(u.prizeWave!==undefined)return false;continue;}
    const count=rewards.get(u.prizeWave),event=history.find(e=>e.wave===u.prizeWave);
    if(!count||event.kind!==u.prize||event.winner!==u.team||u.commander!==(u.team==='player'?0:3)||
      u.unitId!==prizeUnit(m,u.prize,u.team)||u.summonedBy!==u.team+'-castle'||u.assault||u.returned||
      Object.entries(prizes[u.prize].troop).some(([key,v])=>u[key]!==v))return false;
    rewards.set(event.wave,count-1);
  }
  return true;
}
