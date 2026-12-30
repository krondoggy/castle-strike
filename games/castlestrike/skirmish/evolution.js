import { DUEL_SKILLS, GUARD, PACE } from './duel-skills.js';
import { HEROES, deployHero } from './heroes.js';
import { ALTERNATES, describeUltimate } from './alternate-ultimates.js';
import { heroesOf, heroBearer } from './hero-roster.js';
import { training, points, study, studyBot, ULTIMATE_TIER, SPELL_TIER, ULTIMATE_LEVEL, heroLevel } from './lane-training.js';

export const TIERS=[
  {wave:7,level:2,name:'Passive'},
  {wave:12,level:3,name:'Basic spell'},
  {wave:17,level:ULTIMATE_LEVEL,name:'Ultimate'},
  {wave:25,level:7,name:'Specialization'},
  {wave:30,level:9,name:'Legendary'},
];
const node=(name,text)=>({name,text});
const spellNode=({name,icon},text)=>({name,icon,text});
const passive=[
  node('Heart of oak','Gain 6.5% maximum health.'),
  node('Keen edge','Basic attacks hit 13% harder.'),
  node('Quick hands','Reduce the interval between basic attacks by 13%.'),
];
const spec=[
  node('Vanguard','Gain 7% maximum health and 5% basic attack damage.'),
  node('Skirmisher','Gain 0.7m attack reach, 5% attack damage and 7% movement speed outside formation.'),
  node('Invoker','Reduce basic spell cooldowns by 12%.'),
];
const legendary=[
  node('First strike','Use your lane ultimate after 2 attacks. Duel ultimate cooldown drops by 60%.'),
  node('Second wind','Casting your ultimate also heals you for 55 HP in a duel or 65 in lane.'),
  node('War cry','Casting your ultimate rallies you for 4s, speeding up your attacks.'),
];
const basics=['q','w','e'];
export const emptyBuild=()=>[0,0,0,0,0];
export const canLearn=(wave,tier,l)=>Number.isInteger(tier)&&!!TIERS[tier]&&
  (l?.heroXp!==undefined?heroLevel(l)>=TIERS[tier].level:wave>=TIERS[tier].wave-(tier===4?1:0));
export const readyTier=(wave,build,l)=>TIERS.findIndex((_,i)=>canLearn(wave,i,l)&&!build?.[i]&&
  (i!==ULTIMATE_TIER||l?.heroXp===undefined||points(l)>0));
export const validBuild=(b,wave,l)=>Array.isArray(b)&&b.length===5&&b.every((v,i)=>
  Number.isInteger(v)&&v>=0&&v<=(i===2?2:3)&&(!v||canLearn(wave,i,l)));
export function learn(s,i,cmd){
  const {tier,choice}=cmd,m=s.muster,leader=m.leaders[i];
  // Orders without a hero, such as those in older replays, mean the first one.
  const l=cmd.id===undefined?leader:heroBearer(leader,cmd.id);
  const no=message=>({ok:false,message});
  if(!m.evolution||!l?.heroChoice||m.practice)return no('Choose a hero first.');
  if(training(m)&&tier===SPELL_TIER)return study(s,l,choice);
  if(!canLearn(s.wave,tier,l))return no('This talent is still locked.');
  if(!Number.isInteger(choice)||choice<1||choice>(tier===2?2:3))return no('Choose an available talent.');
  if(l.build?.[tier])return no('That choice is locked for this battle.');
  if(training(m)&&tier===ULTIMATE_TIER){
    if(points(l)<1)return no('Save a spell point for your ultimate.');
    // Heroes already on the road learn the same ultimate immediately.
    // Leave their stat talents, health and cooldowns untouched.
    for(const u of s.units)if(u.commander===i&&u.heroStage&&u.hp>0&&u.unitId===l.heroChoice)
      (u.build??=emptyBuild())[tier]=choice;
  }
  (l.build??=emptyBuild())[tier]=choice;
  return {ok:true,message:options(l.heroChoice,tier,l.build)[choice-1].name+' · '+(!training(m)&&tier===4&&s.wave===29?'Ready for wave 30':'Learned')};
}

// A surviving hero gains only the talents chosen since its last march.
// Keep its wounds, position and temporary buffs.
export function refreshHero(u,l,build){
  const hp=u.maxHp;
  deployHero(u,l);
  if(build){
    trainHero(u,build.map((n,j)=>u.build?.[j]?0:n));
    u.build=build;
  }
  u.hp+=u.maxHp-hp;
  delete u.ultimateUsed;
}

// Archived matches use the original wave schedule.
export function activeBuild(l,wave){
  if(!l.build)return;
  if(l.heroXp!==undefined)return l.build.slice();
  return l.build.map((n,i)=>wave>=TIERS[i].wave?n:0);
}
export function trainHero(p,b){
  if(!b)return p;
  p.maxHp=Math.round(p.maxHp*(1+(b[0]===1?.065:0)+(b[3]===1?.07:0)));
  p.damage=Math.round(p.damage*(1+(b[0]===2?.13:0)+([1,2].includes(b[3])?.05:0)));
  if(b[0]===3)p.attackSpeed*=.87;
  if(b[3]===2){
    p.range=Math.round((p.range+.7)*100)/100;
    if(p.speed)p.speed*=1.07;
  }
  return p;
}
const spellBoost=d=>d.kind==='ward'?'Recharge 22% sooner.':
  d.kind==='ring'?'Widen the circle by 25% and shorten cooldown by 10%.':
  'Widen the shot by 30% and extend its reach by 2m.';
export function options(id,tier,build){
  const base=DUEL_SKILLS[id],alt=ALTERNATES[id];
  if(tier===0)return passive;
  if(tier===1)return basics.map(k=>spellNode(base[k],spellBoost(base[k])));
  if(tier===2)return [spellNode(base.r,base.r.text),spellNode(alt,describeUltimate(alt))];
  if(tier===3)return spec;
  return legendary;
}
export function laneUltimate(id,b){
  const alt=ALTERNATES[id];
  return b?.[2]===2?spellNode(alt,describeUltimate(alt,true)):spellNode(DUEL_SKILLS[id].r,HEROES[id].text);
}

// Kits are read-only and shared by identical builds. The combat engine
// keeps cooldowns on each fighter, never in these cached specifications.
const kits=new Map();
// Keep bridge tuning separate from the lane and from archived duel specs.
const health={linnet:-115,varka:-110,ilyra:-115,aurelia:-75,sylva:-95,mira:-75,cael:-70,astrid:-35,
  razka:50,rowth:85,sera:45,mogran:65,faelan:105,drogan:65,tor:40,vargul:80,ossian:80,iselle:75,
  paladin:40,blademaster:40,fenrik:40,garron:40,nyxara:-35,vesper:-30};
const power={linnet:-7,varka:-5,ilyra:-5,faelan:5,drogan:4,tor:5,iselle:3,fenrik:4,rowth:6,sera:5,mogran:6};
// Slower spells favor steady basic damage and healing. Offset that in new
// duels with health alone, leaving every spell and lane stat unchanged.
const pacedHealth={paladin:-70,aurelia:-70,cassian:105,bryn:-25,lucan:-140,blademaster:60,varka:-50,drogan:50,
  razka:-55,mogran:105,deathknight:-75,nyxara:40,vargul:-5,vesper:-25,ossian:-90,sylva:-130,faelan:45,linnet:-65,
  mira:-110,rowth:10,tor:70,orrin:140,skadi:70,fenrik:-5,iselle:-135,sera:20,cael:115,ilyra:90,garron:55};
const stride={faelan:.43,drogan:.43,tor:.445,iselle:.435,blademaster:.47,ossian:.43,mogran:.40,garron:.42,rowth:.42};
// Windups, parries and dodges changed how long each hero survives. Fitted
// with the same bot tournament as pacedHealth.
const stanceHealth={paladin:45,aurelia:370,cassian:85,bryn:145,lucan:330,blademaster:130,varka:160,drogan:180,
  razka:225,mogran:160,deathknight:215,nyxara:290,vargul:155,vesper:375,ossian:115,sylva:415,
  faelan:95,linnet:265,mira:270,rowth:120,tor:90,astrid:215,orrin:95,skadi:345,
  fenrik:125,iselle:210,sera:115,cael:250,ilyra:300,garron:110};
export function fighterKit(f){
  const id=f.unitId,original=DUEL_SKILLS[id],b=f.build||(f.paced?emptyBuild():undefined);
  if(!b||!original)return original;
  const key=id+'/'+b.join('')+(f.stance?'/stance':f.paced?'/paced':'');
  if(kits.has(key))return kits.get(key);
  const k={...original};
  const stats=trainHero({maxHp:k.maxHp+(health[id]||0)+(f.paced&&pacedHealth[id]||0)+(f.stance&&stanceHealth[id]||0),damage:k.attackDamage+(power[id]||0),
    attackSpeed:k.interval,range:k.range,speed:stride[id]||k.speed},b);
  Object.assign(k,{maxHp:stats.maxHp,attackDamage:stats.damage,interval:Math.round(stats.attackSpeed),range:stats.range,speed:stats.speed});
  for(const [j,action] of basics.entries()){
    const d=k[action]={...original[action]};
    if(b[1]===j+1){
      d.text+=' '+spellBoost(d);
      if(d.kind==='ward')d.cooldown*=.78;
      else if(d.kind==='ring'){d.radius*=1.25;d.cooldown*=.9;}
      else{d.radius*=1.3;d.range+=2;}
    }
    d.cooldown=Math.round(d.cooldown*(b[3]===3?.88:1));
  }
  const r=k.r={...original.r};
  if(b[2]===2){
    const alt=ALTERNATES[id];
    k.r={...alt,text:describeUltimate(alt),cooldown:r.cooldown,warmup:r.warmup};
  }
  // Paced ultimates start at twice the length. A smaller cut would rarely
  // earn a second cast before the duel ends.
  if(b[4]===1)k.r.cooldown=Math.round(r.cooldown*(f.paced?.4:.7));
  if(b[4]===2)k.r.selfHeal=(k.r.selfHeal||0)+55;
  if(b[4]===3)k.r.selfRally=Math.max(40,k.r.selfRally||0);
  if(b[4])k.r.text+=' '+legendary[b[4]-1].name+'.';
  if(f.paced)for(const [action,pace] of Object.entries(PACE))
    k[action]={...k[action],cooldown:Math.round(k[action].cooldown*pace)};
  if(f.stance)k.guard=GUARD;
  kits.set(key,k);
  return k;
}

export function trainBot(s,i,difficulty){
  const m=s.muster;
  if(!m.evolution||m.practice)return;
  for(const h of heroesOf(m.leaders[i]))trainHeroBot(s,i,h,difficulty);
  if(training(m))studyBot(s,i,difficulty);
}
function trainHeroBot(s,i,l,difficulty){
  const m=s.muster;
  const kit=DUEL_SKILLS[l.heroChoice];
  const style=(m.seed+17*i)%3;
  for(let tier=0;tier<TIERS.length;tier++){
    if(!canLearn(s.wave,tier,l)||l.build?.[tier])continue;
    const roll=(m.seed+7*i+5*tier)%17;
    let choice=1+roll%(tier===2?2:3);
    if(difficulty==='hard'){
      const allies=m.leaders.slice(i<3?0:3,(i<3?0:3)+m.teamSize);
      const support=allies.flatMap(heroesOf).some(a=>a!==l&&fighterKit({unitId:a.heroChoice,build:a.build}).r.kind==='ward');
      if(tier===0)choice=kit.maxHp<1050?1:style+1;
      if(tier===2&&m.teamSize>1){
        const ward=[kit.r,ALTERNATES[l.heroChoice]].findIndex(d=>d.kind==='ward');
        if(ward>=0)choice=support?2-ward:1+ward;
      }
      if(tier===3)choice=kit.range<4&&style!==2?2:3;
    }
    learn(s,i,{tier,choice,id:l.heroChoice});
  }
}
