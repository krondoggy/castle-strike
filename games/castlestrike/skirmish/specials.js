import { veteran, cooldownOf } from './veterans.js';
import { getAttackReach } from '../src/tactics.js';
import { BLOOM, CARDS } from './armies.js';
import { battleCue } from './battle-cues.js';
import { SIEGE_SPECIALS } from './legendary-siege.js';
import { sunCinder } from './lessons-sun-cinder.js';
import { veilBriar } from './lessons-veil-briar.js';
import { stormOath } from './lessons-storm-oath.js';

export const LESSONS={...sunCinder,...veilBriar,...stormOath};
export const LESSON_DELAY=.9;

// Each entry describes a SECOND ability. The original traits, attacks,
// summons and control immunity continue to use the engine's normal rules.
const skill=(name,color,seconds,base,describe,cast)=>({name,color,seconds,base,describe,cast});
export const SPECIALS={
  ...SIEGE_SPECIALS,
  oak:skill('Root prison','#93de62',9,34,
    n=>'Root up to 3 nearby ground foes for 1.4s and deal '+n+' damage.',
    ({circle,hit},n)=>circle(3.6,3).forEach(t=>hit(t,n,'magic',1.4,'root'))),
  dryad:skill('Briar dart','#d4f581',7,39,
    n=>'Strike for '+n+' and slow by 45% for 3s. Double damage against flyers.',
    ({target:t,hit,status},n)=>{hit(t,air(t)?2*n:n,'piercing');status(t,'slows',.45,3);}),
  nightcat:skill('Night pounce','#77ffcf',7,53,
    n=>'Rake a foe for '+n+' damage, doubled against support troops.',
    ({target:t,hit},n)=>hit(t,CARDS[t.unitId].role==='support'?2*n:n,'normal')),
  druid:skill('Spring rain','#7effab',9,57,
    n=>'Heal up to 4 allies within 9m for '+n+' and wash away poison.',
    ({allies,mend},n)=>allies(9).slice(0,4).forEach(t=>{t.poisons=[];t.poison=t.poisonTime=0;t.poisonTeam=null;mend(t,n);})),
  briarhide:skill('Bear hug','#fcbf65',9,71,
    n=>'Stun one enemy for 1.1s and hit for '+n+' damage. Gain a 45 HP shield for 3s.',
    ({u,target,hit,shield},n)=>{hit(target,n,'normal',1.1);shield(u,45,3);}),
  moth:skill('Dusk pollen','#efa3ff',8,42,
    n=>'Cover up to 3 foes in dust for '+n+' magic damage and strip 2 armor for 6s.',
    ({area,hit,status},n)=>area(4,3).forEach(t=>{hit(t,n);status(t,'armorBreaks',2,6);})),
  briarshot:skill('Bramble field','#edaa44',10,55,
    n=>'Hit 4 targets for '+n+' siege damage and root ground troops for 1s.',
    ({area,hit},n)=>area(3,4).forEach(t=>hit(t,n,'siege',t.kind?0:1,'root'))),
  owl:skill('Moon dive','#e6ffcc',8,64,
    n=>'Sweep a line of 3 foes for '+n+' damage, doubled against siege.',
    ({line,hit},n)=>line(11,1.4,3).forEach(t=>hit(t,n*(CARDS[t.unitId].role==='siege'?2:1),'piercing'))),
  sylva:skill('Crown of thorns','#fec852',11,76,
    n=>'Strike 5 foes for '+n+' and shield the weakest nearby ally for 100 HP for 5s.',
    ({area,allies,shield,hit},n)=>{area(5,5).forEach(t=>hit(t,n));shield(allies(9)[0],100,5);}),
  spore:skill('Fever puff','#ff9452',8,10,
    n=>'Poison 4 nearby ground foes for '+n+'/s for 3s and cut their damage for 3s.',
    ({circle,status},n)=>circle(4,4).forEach(t=>{status(t,'poisons',n,3);t.curseTime=Math.max(t.curseTime,3);})),

  crag:skill('Stone fist','#85dcff',8,47,
    n=>'Hit a foe for '+n+' and strip 4 armor for 4s.',
    ({target,hit,status},n)=>{hit(target,n,'normal');status(target,'armorBreaks',4,4);}),
  harpoon:skill('Sky hook','#77fafd',8,46,
    n=>'Pin two enemies for 1s and deal '+n+' damage. Flyers take 50% more.',
    ({line,hit},n)=>line(11,1.3,2).forEach(t=>hit(t,n*(air(t)?1.5:1),'piercing',1,'root'))),
  ram:skill('Avalanche','#c6efff',9,49,
    n=>'Slam 3 ground troops in a cone for '+n+' and stun for 0.6s.',
    ({cone,hit},n)=>cone(4,3).forEach(t=>hit(t,n,'normal',.6))),
  stormseer:skill('Forked lightning','#57f4ff',8,45,
    n=>'Fork a bolt across 3 enemies for '+n+' damage. Rooted targets take 50% more.',
    ({area,hit},n)=>area(5,3).forEach(t=>hit(t,n*(t.rootTime?1.5:1)))),
  golem:skill('Granite mantle','#9ec9ff',10,105,
    n=>'Gain a '+n+' HP ward for 6s and shock nearby enemies for 35 damage.',
    ({u,circle,shield,hit},n)=>{shield(u,n,6);circle(3.5,4).forEach(t=>hit(t,35));}),
  rune:skill('Rune collapse','#938bff',9,58,
    n=>'Mark 3 enemies for '+n+' damage and reduce their damage for 5s.',
    ({area,hit},n)=>area(3.8,3).forEach(t=>{hit(t,n);t.curseTime=Math.max(5,t.curseTime);})),
  coil:skill('Rail burst','#57dfff',11,78,
    n=>'Pierce 4 targets in a line for '+n+' siege damage. Buildings take 50% more.',
    ({line,hit},n)=>line(18,1.5,4).forEach(t=>hit(t,n*(t.kind?1.5:1),'siege'))),
  roc:skill('Eye of the storm','#d7ffff',9,47,
    n=>'Hit 4 foes for '+n+' and slow by 55% for 2s.',
    ({area,hit,status},n)=>area(4,4).forEach(t=>{hit(t,n);status(t,'slows',.55,2);})),
  tor:skill('Sky split','#6df2ff',11,88,
    n=>'Call lightning on up to 4 nearby enemies for '+n+' each and stun for 0.8s.',
    ({circle,hit},n)=>circle(6,4).forEach(t=>hit(t,n,'magic',.8))),
  rain:skill('Cleansing tide','#5abcff',9,49,
    n=>'Restore '+n+' HP to 4 allies, removing slows and armor breaks.',
    ({allies,mend},n)=>allies(10).slice(0,4).forEach(t=>{
      t.slows=[];t.armorBreaks=[];t.armorBreak=t.slowTime=t.slowAmount=0;mend(t,n);
    })),

  vigil:skill('Hold fast','#ffdfac',8,60,
    n=>'Raise a '+n+' HP ward for 4s on yourself and one wounded ally.',
    ({u,allies,shield},n)=>{shield(u,n,4);const other=allies(5).find(t=>t!==u);if(other)shield(other,n,4);}),
  quarrel:skill('Searing bolt','#ffb960',7,49,
    n=>'Pierce 2 enemies for '+n+' and burn them for 5/s for 3s.',
    ({line,hit,status},n)=>line(13,1.1,2).forEach(t=>{hit(t,n,'piercing');status(t,'poisons',5,3);})),
  monk:skill('Palm strike','#ff9b83',7,38,
    n=>'Hit for '+n+' damage and interrupt with a 0.5s stun.',
    ({target,hit},n)=>hit(target,n,'normal',.5)),
  templar:skill('Consecration','#ffdf73',9,48,
    n=>'Smite up to 3 nearby foes for '+n+' and heal 2 allies for '+n+'.',
    ({circle,hit,allies,mend},n)=>{circle(3.5,3).forEach(t=>hit(t,n));allies(5).slice(0,2).forEach(t=>mend(t,n));}),
  abbess:skill('Vesper prayer','#fff1c0',10,64,
    n=>'Ward the 3 most wounded allies within 9m for '+n+' HP for 6s.',
    ({allies,shield},n)=>allies(9).slice(0,3).forEach(t=>shield(t,n,6))),
  crusader:skill('Sacred charge','#ffc077',9,68,
    n=>'Pierce 3 foes in front for '+n+'. Gain 12 HP for each enemy struck.',
    ({u,line,hit,mend},n)=>line(6,1.25,3).forEach(t=>{hit(t,n,'normal');mend(u,12);})),
  belfry:skill('Doom chime','#f89773',10,60,
    n=>'Ring for '+n+' siege damage on 3 targets. Stun troops for 0.9s.',
    ({area,hit},n)=>area(4,3).forEach(t=>hit(t,n,'siege',t.kind?0:.9))),
  seraph:skill('Mercy flight','#fff7b5',10,68,
    n=>'Heal 3 allies for '+n+' and rally the weakest for 3s.',
    ({allies,mend},n)=>{const group=allies(10).slice(0,3);group.forEach(t=>mend(t,n));group[0].rallyTime=Math.max(group[0].rallyTime,3);}),
  iselle:skill('Royal edict','#ffd265',11,84,
    n=>'Smite 4 foes in a cone for '+n+' and rally 4 allies for 3s.',
    ({cone,hit,allies},n)=>{cone(6,4).forEach(t=>hit(t,n));allies(7).slice(0,4).forEach(t=>t.rallyTime=Math.max(t.rallyTime,3));}),
  censor:skill('Ash sentence','#ff8461',8,56,
    n=>'Hit 2 enemies for '+n+' damage. Double against cursed targets.',
    ({area,hit},n)=>area(3,2).forEach(t=>hit(t,t.curseTime?2*n:n))),

  engineer:skill('Sabotage','#ffc364',9,59,
    n=>'Hit 2 targets for '+n+' and cut troop armor by 3 for 5s. Double against siege.',
    ({area,hit,status},n)=>area(3,2).forEach(t=>{hit(t,CARDS[t.unitId].role==='siege'?2*n:n);status(t,'armorBreaks',3,5);})),
  drummer:skill('Battle rhythm','#ff8d58',9,43,
    n=>'Shield 4 allies for '+n+' HP for 4s and rally them for 2s.',
    ({allies,shield},n)=>allies(9).slice(0,4).forEach(t=>{shield(t,n,4);t.rallyTime=Math.max(t.rallyTime,2);})),
  reaper:skill('Final cut','#c384ff',8,63,
    n=>'Slash for '+n+' damage, doubled below 35% target HP. Heal 35 HP.',
    ({u,target:t,hit,mend},n)=>{hit(t,t.hp<t.maxHp*.35?2*n:n,'normal');mend(u,35);}),

  footman:skill('Shieldbreaker','#ffbf5f',8,29,
    n=>'Bash for '+n+' damage and stun for 0.7s.',
    ({hit,target},n)=>hit(target,n,'normal',.7)),
  archer:skill('Split arrow','#c4ff8d',7,26,
    n=>'Volley up to 3 enemies for '+n+' each. Flyers take double.',
    ({area,hit},n)=>area(5,3).forEach(t=>hit(t,n*(air(t)?2:1),'piercing'))),
  spearman:skill('Impale','#eddfaf',7,37,
    n=>'Pierce up to 3 enemies in a line for '+n+' damage each.',
    ({line,hit},n)=>line(5,1,3).forEach(t=>hit(t,n,'normal'))),
  knight:skill('Dawn rush','#ffd775',9,58,
    n=>'Trample a cone for '+n+' damage and slow by 40% for 2s.',
    ({cone,hit,status},n)=>cone(4,4).forEach(t=>{hit(t,n,'normal');status(t,'slows',.4,2);})),
  priest:skill('Sanctuary','#fff2b0',9,66,
    n=>'Ward the most wounded nearby ally with a '+n+' HP shield for 5s.',
    ({allies,shield},n)=>shield(allies(10)[0],n,5)),
  mage:skill('Starfall','#92bdff',9,52,
    n=>'Call down a meteor for '+n+' damage to up to 4 foes within 3m.',
    ({area,hit},n)=>area(3,4).forEach(t=>hit(t,n))),
  ballista:skill('Gate spike','#ffac4b',10,84,
    n=>'Fire a heavy bolt for '+n+' damage. Double against buildings.',
    ({hit,target},n)=>hit(target,n*(target.kind?2:1),'siege')),
  gryphon:skill('Storm cage','#7af6ff',9,46,
    n=>'Shock up to 3 foes for '+n+' each and root them for 1.2s.',
    ({area,hit},n)=>area(4,3).forEach(t=>hit(t,n,'magic',1.2,'root'))),
  paladin:skill('Sunrise','#ffe380',11,56,
    n=>'Heal up to 5 nearby allies for '+n+' and lift their curses.',
    ({allies,mend},n)=>allies(7).slice(0,5).forEach(t=>{t.curseTime=0;mend(t,n);})),

  grunt:skill('Blood price','#ff654b',7,34,
    n=>'Slash for '+n+' damage, doubled below half health.',
    ({u,hit,target},n)=>hit(target,n*(u.hp<u.maxHp/2?2:1),'normal')),
  headhunter:skill('Venom bloom','#c7ee4d',8,7,
    n=>'Spread venom to 3 foes for '+n+' damage per second for 2s.',
    ({area,status},n)=>area(3.6,3).forEach(t=>status(t,'poisons',n,2))),
  raider:skill('Pack ambush','#ff995d',7,46,
    n=>'Bite for '+n+' damage. Deal 50% extra to rooted or stunned prey.',
    ({hit,target:t},n)=>hit(t,n*(t.rootTime||t.stunTime?1.5:1),'normal')),
  shaman:skill('Ember pact','#ff8530',9,40,
    n=>'Restore '+n+' HP to 3 allies and rally them for 2s (+35% attack speed).',
    ({allies,mend},n)=>allies(9).slice(0,3).forEach(t=>{mend(t,n);t.rallyTime=Math.max(2,t.rallyTime);})),
  ironmaw:skill('Rend plate','#ffc085',8,2,
    n=>'Shred '+n+' armor from up to 4 foes in front for 5s. Hit each for 32.',
    ({cone,status,hit},n)=>cone(3.7,4).forEach(t=>{hit(t,32,'normal');status(t,'armorBreaks',n,5);})),
  demolisher:skill('Pitch shower','#ff6932',10,39,
    n=>'Bombard up to 5 targets for '+n+' each and burn troops for 6/s for 3s.',
    ({area,hit,status},n)=>area(4,5).forEach(t=>{hit(t,n,'siege');if(!t.kind)status(t,'poisons',6,3);})),
  tauren:skill('Fault line','#ff9c45',10,72,
    n=>'Crack the ground in a 7m line for '+n+' damage and root 5 foes for 1s.',
    ({line,hit},n)=>line(7,1.85,5).forEach(t=>hit(t,n,'normal',1,'root'))),
  wyvern:skill('Acid rain','#b3fb46',8,44,
    n=>'Spit acid at up to 3 foes for '+n+' each and strip 3 armor for 4s.',
    ({area,hit,status},n)=>area(3.5,3).forEach(t=>{hit(t,n);status(t,'armorBreaks',3,4);})),
  blademaster:skill('Ash cyclone','#ff5029',9,86,
    n=>'Spin through up to 5 nearby foes for '+n+' each. Heal 12 HP per hit.',
    ({circle,hit,mend,u},n)=>circle(4,5).forEach(t=>{hit(t,n,'normal');mend(u,12);})),

  ghoul:skill('Devour','#ff9279',7,29,
    n=>'Bite for '+n+' damage and regain '+n+' HP.',
    ({u,target,hit,mend},n)=>{hit(target,n,'normal');mend(u,n);}),
  skeleton:skill('Bone bulwark','#d3ebd5',9,50,
    n=>'Form a '+n+' HP bone shield for 5s and jab for 22.',
    ({shield,u,hit,target},n)=>{shield(u,n,5);hit(target,22,'normal');}),
  cryptfiend:skill('Silk tomb','#d8bfff',9,31,
    n=>'Bind up to 3 foes in webs for 1.6s and deal '+n+' damage.',
    ({area,hit},n)=>area(3,3).forEach(t=>hit(t,n,'magic',1.6,'root'))),
  necromancer:skill('Grave tithe','#8fff98',9,36,
    n=>'Deal '+n+' magic damage. Heal up to 3 allies for '+n+', favoring summons.',
    ({allies,hit,mend,target},n)=>{
      hit(target,n);
      allies(12).sort((a,b)=>Number(!!b.summonedBy)-Number(!!a.summonedBy)).slice(0,3).forEach(t=>mend(t,n));
    }),
  banshee:skill('Death wail','#95ffe2',9,41,
    n=>'Scream for '+n+' damage and curse up to 4 foes for 4s.',
    ({area,hit},n)=>area(4,4).forEach(t=>{hit(t,n);t.curseTime=Math.max(4,t.curseTime);})),
  abomination:skill('Rot burst','#b5e65e',10,12,
    n=>'Infect 5 nearby foes for '+n+'/s and slow them by 45% for 4s.',
    ({circle,status},n)=>circle(4.6,5).forEach(t=>{status(t,'poisons',n,4);status(t,'slows',.45,4);})),
  graveengine:skill('Last toll','#ad8cff',10,51,
    n=>'Sound a death knell for '+n+' damage to 4 targets. Double against cursed troops.',
    ({area,hit},n)=>area(4,4).forEach(t=>hit(t,n*(t.curseTime>0?2:1),t.kind?'siege':'magic'))),
  frostwyrm:skill('Glacial rift','#89eaff',10,58,
    n=>'Freeze a lane of up to 5 foes for 0.8s and deal '+n+' damage each.',
    ({line,hit},n)=>line(12,2.4,5).forEach(t=>hit(t,n,'magic',.8))),
  deathknight:skill('End of days','#db93ff',11,96,
    n=>'Reap 4 nearby foes for '+n+' each. Gain a 35 HP ward per target for 5s.',
    ({circle,shield,u,hit},n)=>{
      const victims=circle(5,4);victims.forEach(t=>hit(t,n));shield(u,victims.length*35,5);
    }),
};
export const MAX_SKILL=3;
export function costOf(id,tier){
  if(tier>=MAX_SKILL||CARDS[id]?.legendary)return null;
  return Math.ceil((60+CARDS[id].cost*.4)*[1,1.9,3.3][tier]/5)*5;
}
export const skillText=(id,tier=0)=>tier?LESSONS[id][tier-1].text:SPECIALS[id].describe(SPECIALS[id].base);
const air=t=>CARDS[t.unitId]?.role==='flying';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=t=>({x:t.x,z:t.z,y:air(t)?3.9:t.kind?2.3:1.2});

// Keep transient sound and animation cues out of replays and campaign saves.
const cues=new WeakMap();
export function takeCasts(state){
  const queue=cues.get(state);
  if(!queue)return [];
  cues.delete(state);
  return queue;
}

export function castSpecial(s,u,target,tools,raiseFallen){
  if(u.summonedBy||!u.attacks)return;
  // Follow-ups recheck range and target on every release. Losing contact or
  // getting stunned holds the next move, but never banks it across cycles.
  const chain=s.time<u.specialReady;
  if(chain&&(!u.lesson||s.time+.00001<u.lesson.at))return;
  if(!chain&&u.lesson)u.lesson=null;
  const lesson=chain?u.lesson.tier:0;
  const id=u.unitId,card=CARDS[id],d=SPECIALS[id];
  const winding=u.castAt>0;
  if(winding&&s.time+.00001<u.castAt)return;
  // A stagger or loss of target cancels a windup without spending cooldown.
  const late=winding&&s.time-u.castAt>.11;
  u.castAt=0;
  if(late||!target||target.hp<=0||(target.kind&&card.role!=='siege'&&!card.legendary)||
    distance(u,target)>getAttackReach(u,target)+(winding?1.15:.1))return;
  if(!winding&&!chain){
    u.castAt=s.time+.4;
    return;
  }
  const {nearby,abilityHits,applyStatus,heal}=tools;
  const victims=new Set(),friends=new Set();
  const sortFrom=p=>(a,b)=>distance(p,a)-distance(p,b)||a.id.localeCompare(b.id);
  const foes=(from,r)=>nearby(from,target.team,r,card.canHitAir).sort(sortFrom(from));
  const includeTarget=(list,max)=>[target,...list.filter(t=>t!==target)].slice(0,max);
  const along=(range,width,max,fan=false)=>{
    const length=distance(u,target)||1;
    const x=(target.x-u.x)/length,z=(target.z-u.z)/length;
    return includeTarget(foes(u,range).filter(t=>{
      const a=t.x-u.x,b=t.z-u.z,depth=a*x+b*z;
      return depth>0&&Math.abs(a*z-b*x)<(fan?depth:width);
    }),max);
  };
  const spell={
    u,target,
    revive:(source,percent)=>raiseFallen(source,percent,t=>friends.add(t)),
    role:t=>t.kind?'building':CARDS[t.unitId].role,
    rally(t,seconds){friends.add(t);t.rallyTime=Math.max(t.rallyTime,seconds);},
    curse(t,seconds){
      if(t.kind)return;
      victims.add(t);t.curseTime=Math.max(t.curseTime,seconds);
    },
    cleanse(t){
      friends.add(t);
      t.poisons=[];t.slows=[];t.armorBreaks=[];
      t.poison=t.poisonTime=t.curseTime=t.slowTime=t.slowAmount=t.armorBreak=0;
      t.poisonTeam=null;
    },
    area:(r,k)=>includeTarget(foes(target,r),k),
    circle:(r,k)=>includeTarget(foes(u,r),k),
    line:along,cone:(r,k)=>along(r,0,k,true),
    allies:r=>nearby(u,u.team,r).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id)),
    hit(t,damage,type='magic',duration=0,control='stun'){
      victims.add(t);
      abilityHits.push({target:t,damage,type,source:u,...(duration?{control,duration}:{})});
    },
    // Keep enhanced poison and slows independent of the caster's basic
    // attack. Only the strongest instance of each status applies.
    status(t,key,n,seconds){
      if(t.kind)return;
      victims.add(t);
      applyStatus(t,key,n,seconds,{id:u.id+(lesson?'-lesson'+lesson:'-special'),team:u.team,unitId:id});
    },
    mend(t,n){friends.add(t);heal(t,n,u);},
    shield(t,n,seconds){
      friends.add(t);
      if(n<t.shield)return;
      t.shield=n;t.escortUntil=s.time+seconds;
      t.shieldSource={id:u.id,team:u.team};
    },
  };
  const move=lesson?LESSONS[id][lesson-1]:d;
  if(lesson){
    move.cast(spell);
  }else{
    // Only the opening special triggers faction and veteran bonuses.
    d.cast(spell,d.base);
    const path=veteran(id,u.branch);
    if(path?.burst)spell.hit(target,path.burst);
    if(path?.guard||path?.mend){
      const ally=spell.allies(10)[0];
      if(ally&&path.guard)spell.shield(ally,path.guard,6);
      if(ally&&path.mend)spell.mend(ally,path.mend);
    }
    if(card.faction==='grove'){
      const wounded=spell.allies(BLOOM.radius).filter(t=>t.hp<t.maxHp);
      const bloom=wounded.slice(0,u.tradition==='bloom'?2:1);
      for(const ally of bloom)spell.mend(ally,BLOOM.heal);
      if(bloom.length>1)battleCue(s,'bloom',u,bloom);
    }
    if(card.faction==='storm'&&victims.size){
      const fork=u.tradition==='tempest';
      const chain=foes(target,fork?6:4).filter(t=>!victims.has(t));
      const arcs=chain.slice(0,fork?2:1);
      for(const next of arcs)spell.hit(next,22);
      if(fork&&arcs.length)battleCue(s,'tempest',u,arcs);
    }
    u.specialReady=s.time+cooldownOf(d.seconds,path);
  }
  if(u.specialLevel){
    const at=s.time+LESSON_DELAY;
    u.lesson=lesson<u.specialLevel&&at<u.specialReady?{tier:lesson+1,at}:null;
  }
  const queue=cues.get(s)||[];
  if(queue.length>=96)queue.shift();
  queue.push({unitId:id,sourceId:u.id,at:s.time,source:point(u),tier:u.specialLevel,lesson,name:move.name,style:move.style,
    targets:[...victims].map(point),allies:[...friends].map(point)});
  cues.set(s,queue);
  return lesson;
}
