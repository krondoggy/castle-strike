import { Vector3 } from '../vendor/three.module.js';
import { attackPose, ease, lerp } from './render-motion.js';
import { legendMotion, leviathanRate } from './legend-motion.js';
import { engineMotion } from './field-engines.js';

const {sin,cos,PI,max,min,abs}=Math;
const sides=[-1,1], side=d=>d>0?'R':'L';
const nock=new Vector3();

// A step covers this distance in model space. Both renderers use the same
// ground distance so a boost, a slow or a change of camera never spins feet.
export function strideLength(data){
  if(data.legendary)return data.stride||.948;
  if(data.type==='mounted'||data.type==='beast')return .89;
  if(data.type==='spider')return .616;
  if(data.rig==='ghoul')return .654;
  return data.heavy?.742:.706;
}

// Both renderers pick the same starting foot for a soldier, even after
// leaving the viewport, rebuilding a model or replaying a saved battle.
export function gaitOffset(id){
  let n=0;
  for(let i=0;i<id?.length;i++)n=(31*n+id.charCodeAt(i))|0;
  return (Math.imul(n,0x9e3779b1)>>>0)/4294967296;
}

// Keep weapon trails and the hand carrying the weapon on the same plane.
// 0 jabs forward, 2 comes down from above, +/-1 cuts from right/left.
const jabs=new Set(['spearman','bryn','crusader','ram','mammoth','nightcat','briarhide','spore','monk']);
const overhead=new Set(['tauren','paladin','tor','orrin','mogran','garron','titan','golem','oak']);
export function meleeStyle(id,attackIndex=1){
  if(jabs.has(id))return 0;
  if(overhead.has(id))return 2;
  return attackIndex%2===0?-1:1;
}

// Local X tips a limb toward the front when it is raised, and toward the
// back when it hangs down. Keep the grip independent of the elbow angle.
function grip(l,s,arm,bend,tilt,sweep=0,roll=0) {
  l['arm'+s].rotation.x=arm;
  l['elbow'+s].rotation.x=bend;
  l['hand'+s].rotation.set(tilt-arm-bend,sweep,roll);
}

// Solve the shoulder and elbow so the fist reaches a point measured from the
// shoulder, in the arm's own forward plane. The elbow hangs below the line.
function reach(arm,elbow,hand,y,z){
  const upper=elbow.userData.restPosition,lower=hand.userData.restPosition;
  const a=Math.hypot(upper.y,upper.z),b=Math.hypot(lower.y,lower.z);
  const distance=min(a+b-.004,max(abs(a-b)+.004,Math.hypot(y,z)));
  const bend=Math.acos(min(1,max(-1,(distance*distance-a*a-b*b)/(2*a*b))));
  let line=Math.atan2(z,-y);
  if(line<-PI/2)line+=2*PI; // over the shoulder, never around the back
  const top=line-Math.atan2(b*sin(bend),a+b*cos(bend));
  const x=Math.atan2(upper.z,-upper.y)-top;
  return [x,Math.atan2(lower.z,-lower.y)-top-bend-x];
}

// Drive a long weapon along its own shaft. The point is level and on the
// target before the arm extends, so the tip travels in a straight line.
// amount blends from the carried pose, push runs from drawn back to extended.
function aimShaft(l,amount,push,back,front,{pitch=0,yaw=0,lift=0}={}){
  const {armR:arm,elbowR:elbow,handR:hand}=l;
  const from=reach(arm,elbow,hand,...back),to=reach(arm,elbow,hand,...front);
  const x=lerp(from[0],to[0],push),bend=lerp(from[1],to[1],push);
  arm.rotation.x=lerp(arm.rotation.x,x,amount);
  arm.rotation.y=lerp(arm.rotation.y,0,amount);
  arm.rotation.z=lerp(arm.rotation.z,.03,amount);
  elbow.rotation.x=lerp(elbow.rotation.x,bend,amount);
  hand.rotation.x=lerp(hand.rotation.x,PI/2-lift-pitch-x-bend,amount);
  hand.rotation.y=lerp(hand.rotation.y,0,amount);
  hand.rotation.z=lerp(hand.rotation.z,yaw,amount);
}
const release=p=>ease((p-.29)/.15);

function thrustPose(data,p,alert,walk,tight){
  const l=data.limbs,lance=data.model==='crusader';
  // Between attacks a pikeman keeps the point toward the enemy.
  const ready=lance?0:.58*alert*(1-walk);
  const level=lerp(ready,1,ease(p/.2)*(1-ease((p-.64)/.34)));
  if(level<=0)return;
  const push=release(p)*(1-ease((p-.475)/.2));
  // Close up, draw the hand further back so the point meets the armor.
  const near=tight*.42;
  aimShaft(l,level,push,[-.42,-.3-.24*tight],[-.13,.9-near],{
    pitch:l.body.rotation.x+(l.horse?.rotation.x||0),
    // The crusader's shaft is set at an angle outside the shoulder.
    yaw:l.body.rotation.y+(lance?.281:-.09),lift:lance?-.07:.02,
  });
}

// A javelin is carried back over the shoulder with its point forward, then
// leaves the hand flat. The empty arm swings through after the release.
function throwPose(data,p){
  const l=data.limbs;
  const amount=ease(p/.2)*(1-ease((p-.6)/.36));
  if(amount<=0)return;
  aimShaft(l,amount,release(p),[.37,-.3],[.08,.9],{
    pitch:l.body.rotation.x,yaw:l.body.rotation.y-.06,lift:.13*(1-release(p)),
  });
  const through=ease((p-.44)/.14)*(1-ease((p-.6)/.34));
  l.armR.rotation.x+=.72*through;
}

// Alternate the sticks on the drum skin. The second beat follows the blow.
function drumPose(data,p,alternate){
  const l=data.limbs;
  const amount=ease(p/.17)*(1-ease((p-.68)/.3));
  if(amount<=0)return;
  for(const d of sides){
    const s=side(d),delay=(d>0)===alternate?.15:0;
    const hit=ease((p-delay-.31)/.13)*(1-ease((p-delay-.46)/.15));
    const [x,bend]=reach(l['arm'+s],l['elbow'+s],l['hand'+s],lerp(.12,-.27,hit),lerp(.42,.26,hit));
    const blend=(joint,axis,value)=>{joint.rotation[axis]=lerp(joint.rotation[axis],value,amount);};
    blend(l['arm'+s],'x',x);blend(l['arm'+s],'z',-d*.24);blend(l['arm'+s],'y',-d*.12);
    blend(l['elbow'+s],'x',bend);
    blend(l['hand'+s],'x',lerp(-.62,.63,hit)-x-bend);
    blend(l['hand'+s],'z',d*.3);
  }
}

// Stone and timber fists rise together above the head and fall together.
function slamPose(data,p){
  const l=data.limbs;
  const amount=ease(p/.21)*(1-ease((p-.6)/.37));
  if(amount<=0)return;
  const fall=release(p),raise=ease(p/.25)*(1-fall);
  l.body.rotation.x+=.2*fall*amount-.12*raise;
  l.body.rotation.y*=1-.8*fall*amount; // coil, then square up
  for(const d of sides){
    const s=side(d),arm=l['arm'+s],elbow=l['elbow'+s],hand=l['hand'+s];
    const up=reach(arm,elbow,hand,.86,.02),down=reach(arm,elbow,hand,-.36,.82);
    const x=lerp(up[0],down[0],fall),bend=lerp(up[1],down[1],fall);
    arm.rotation.x=lerp(arm.rotation.x,x,amount);
    arm.rotation.y=lerp(arm.rotation.y,d*(.55*(1-fall)-.24*fall),amount);
    arm.rotation.z=lerp(arm.rotation.z,d*.1,amount);
    elbow.rotation.x=lerp(elbow.rotation.x,bend,amount);
    hand.rotation.x=lerp(hand.rotation.x,.2-x-bend,amount);
    hand.rotation.y=lerp(hand.rotation.y,0,amount);
    hand.rotation.z=lerp(hand.rotation.z,0,amount);
  }
}

// Monks stand tall behind a raised guard and punch straight from the hip.
function punchPose(data,p,alternate,alert,walk,tight){
  const l=data.limbs;
  const guard=max(.7*alert*(1-walk),ease(p/.16)*(1-ease((p-.66)/.32)));
  if(guard<=0)return;
  const push=release(p)*(1-ease((p-.47)/.17)),load=ease(p/.25)*(1-release(p));
  for(const d of sides){
    const s=side(d),punch=(d>0)!==alternate;
    const [x,bend]=reach(l['arm'+s],l['elbow'+s],l['hand'+s],
      punch?lerp(-.2-.18*load,.02,push):-.12,punch?lerp(.42-.34*load,.93-.2*tight,push):.46);
    const blend=(joint,axis,value)=>{joint.rotation[axis]=lerp(joint.rotation[axis],value,guard);};
    blend(l['arm'+s],'x',x);blend(l['arm'+s],'z',0);
    blend(l['arm'+s],'y',punch?-l.body.rotation.y*push-d*.1:-d*.3);
    blend(l['elbow'+s],'x',bend);blend(l['hand'+s],'x',PI/2-.25-x-bend);
  }
}

const slammers=new Set(['oak','golem','mogran']);
const twins=new Set(['sera','vargul']);
// These champions already fill their frame and lean on a huge weapon.
const giants=new Set(['ossian','vargul','sera','bryn','drogan','abomination','blademaster','tauren','ironmaw','garron','faelan']);

// One half-cycle is one planted step. Use the actual joint offsets, including
// the forward bend built into the meshes, to solve both bones to the sole.
function stepLeg(hip,knee,foot,phase,walk,length,lift,stance=0,spread=0,step=0) {
  const cycle=(phase/PI)%2, swing=max(0,cycle-1);
  // Offset the hip's weight shift so the supporting foot stays put. Lift
  // the returning knee early and extend the heel before it takes the load.
  const rest=hip.userData.restPosition;
  const z=walk*length*(.5-cycle+2*ease(swing))+(1-walk)*stance+rest.z-hip.position.z;
  spread+=rest.x-hip.position.x;
  const arc=sin(PI*swing)**2*walk;
  const y=hip.position.y-.145-lift*arc*(1+.22*cos(PI*swing))-.32*step*(1-step)*(1-walk);
  const reach=Math.hypot(y,spread),distance=Math.hypot(reach,z);
  const upper=knee.userData.restPosition,lower=foot.userData.restPosition;
  const a=upper.length(),b=lower.length();
  const bend=Math.acos(min(1,max(-1,(distance*distance-a*a-b*b)/(2*a*b))));
  const pitch=Math.atan2(z,reach)+Math.atan2(b*sin(bend),a+b*cos(bend));
  const roll=Math.atan2(spread,y);
  hip.rotation.set(Math.atan2(upper.z,-upper.y)-pitch,0,roll,'ZXY');
  knee.rotation.x=Math.atan2(lower.z,-lower.y)-pitch+bend-hip.rotation.x;
  const toe=arc*(.19+.78*cos(PI*swing));
  foot.rotation.set(toe-hip.rotation.x-knee.rotation.x,0,-roll);
}

function mount(l,t,gait,walk,idle,pose,down,wolf,length) {
  const {windup:w,strike:k,follow}=pose;
  // Gallop: the hind legs gather and push together, then the front pair
  // reaches and lands. The back rocks once per stride between the two.
  const rock=sin(gait-.35),load=sin(gait)*walk;
  const bounce=-(.091+.062*cos(2*gait-.31))*walk-.045*w-.056*follow;
  const pitch=rock*walk*(wolf?.15:.125)-w*.27+k*.1;
  l.horse.position.y+=bounce-down*.52+.024*idle*(1-walk);
  l.horse.position.x-=.02*load;
  l.horse.rotation.z=.028*load;
  l.horse.rotation.x=pitch+down*.34;
  l.beast.rotation.x=idle*.074+(.1-.2*sin(gait-1))*walk+k*(wolf?.402:.172)-.086*follow;
  l.beast.rotation.y=.079*load+.091*idle*(1-walk);
  l.beast.position.z+=k*(wolf?.423:.165)+.077*sin(2*gait-.95)*walk;
  l.tail.rotation.set(.13+walk*(.26+.17*sin(gait*2-1.2))+idle*.093+.24*follow,
    sin(t*3.8+idle)*.206+walk*.28*sin(gait-.8),.106*load);
  for(const d of sides){
    for(const f of sides){
      const key=side(d)+(f>0?'F':'B');
      const p=gait+(f>0?PI+(d<0?.6:0):d>0?.7:0);
      const hip=l['hoof'+key];
      hip.position.y+=bounce-down*.47+(f>0?w*.12-(wolf?.02*walk:0):0)-.3*f*(pitch+w*.27-k*.1)-.05*walk;
      stepLeg(hip,l['hock'+key],l['foot'+key],p,walk,length,f>0?.32:.22,d*f*.09);
    }
    if(!l['leg'+side(d)])continue;
    l['leg'+side(d)].rotation.set(-.634,0,d*.512);
    l['shin'+side(d)].rotation.set(.927,0,-d*.26);
  }
}

// Radians per second. The canvas sprite cache samples the same full beat.
export const wingRate={gryphon:5.28,owl:4.27,roc:5.97,seraph:3.57,wyvern:6.73,frostwyrm:4.55,leviathan:leviathanRate};
function flyer(l,id,t,walk,pose,down,phase){
  const {windup:w,strike:k,follow}=pose;
  const eagle=id==='gryphon',ice=id==='frostwyrm',angel=id==='seraph',owl=id==='owl';
  // A quicker power stroke, a folding recovery and a trailing wing tip.
  const cycle=t*wingRate[id]+phase;
  const beat=cycle-(owl?.43:angel?.12:.26)*sin(cycle);
  const flap=sin(beat)*(1-down);
  const stroke=angel?.36:owl?.428:id==='roc'?.603:.535;
  const dive=angel?.146:eagle?.503:.316;
  l.body.rotation.set(.121*walk-w*.44+k*dive+.055*sin(cycle-.7)-.13*follow,
    .061*sin(cycle*.5),.052*flap);
  l.body.position.z+=k*.371-w*.155;
  l.head.rotation.x=-.114*walk-w*.321+k*.293-.074*sin(cycle-1.1);
  if(owl)l.head.rotation.y=.273*sin(cycle)*(1-w-k);
  l.head.position.z+=k*(ice?.463:.29);
  l.tail.rotation.set(-.093+.238*sin(beat-.871)+.193*follow,.285*sin(t*2.67+phase),0);
  for(const d of sides){
    const s=side(d);
    l['wing'+s].rotation.set(.085*cos(beat),d*(.104+walk*.118+.09*cos(beat)+.117*follow),d*((angel?.33:.159)+stroke*flap+w*.439-k*.279+down*.661+.18*follow));
    l['fan'+s].rotation.set(.151*sin(beat-.67),.217+.182*cos(beat-.49),.492*sin(beat-1.238)-.234+down*.77-.193*follow);
  }
  return 3.786-.197*cos(cycle-.49)+.22*w-.471*k;
}

function crawler(l,gait,walk,idle,w,k,down){
  l.body.position.y+=idle*.047+walk*.054*sin(2*gait)-down*.621;
  l.body.rotation.x=-w*.272+k*.221;
  l.body.position.z+=k*.39-w*.167;
  l.head.rotation.x=-w*.553+k*.187;
  for(const d of sides)for(let i=0;i<4;i++){
    const name=side(d)+i;
    const p=gait+i*(PI-.29)+d*PI/2,raised=max(0,sin(p))**2*walk;
    l['leg'+name].rotation.set(0,d*((1.5-i)*.421+cos(p)*.264*walk),d*(raised*.257+down*.68));
    l['tip'+name].rotation.z=d*(.275*raised-.76*down);
  }
}

function siege(l,id,model,t,walk,angle,progress,w,k,down){
  for(const axle of ['wheelLF','wheelRF','wheelLB','wheelRB'])l[axle].rotation.x=angle;
  // The frame squats as it is wound, kicks up at the shot and rocks to rest.
  const shake=progress>.44&&progress<1?sin((progress-.44)*24)*(1-ease((progress-.44)/.5)):0;
  l.body.rotation.x=.014*walk*sin(angle*4)-.045*w+.09*k+.05*shake;
  l.body.position.y+=.035*abs(shake);
  l.body.position.z+=.058*w-.268*k;
  l.body.position.y-=down*.255;
  if(model==='belfry'){
    // Swing the bell from its headstock and let it ring down after the toll.
    const ring=progress>.44&&progress<1?sin((progress-.44)*21)*(1-ease((progress-.44)/.56)):0;
    const angle=.05*sin(t*1.7)-.42*w+.5*k+.24*ring,pivot=1.42;
    l.weapon.rotation.x=angle;
    l.weapon.position.y+=pivot*(1-cos(angle));
    l.weapon.position.z-=pivot*sin(angle);
  }else if(id==='graveengine'){
    l.weapon.rotation.y=t*1.14+k*PI*.88;
    l.weapon.position.y+=.126*sin(t*3.179)+w*.366;
    l.weapon.scale.setScalar(1+.271*w-.243*k);
  }else{
    const catapult=id!=='ballista';
    l.weapon.rotation.x=catapult?.135-.327*w+1.795*k:-.106-w*.159+k*.146;
    l.weapon.position.z+=catapult?0:-.45*k;
    l.ammo.visible=progress<.44||progress>.82;
    l.ammo.scale.setScalar(progress>.82?ease((progress-.82)/.18):1);
    if(!catapult)l.ammo.position.z+=-.37*w+1.025*k;
    else l.ammo.rotation.x=-l.weapon.rotation.x;
  }
}

// Additional ability accents layer over the ordinary combat cycle. Never
// restart or reschedule the damage animation to accommodate a visual.
function gesture(l,id,at) {
  const force=sin(at*PI);
  if(id==='skeleton'){
    l.body.position.y-=.749*(1-ease(at));
    l.head.rotation.x+=.851*(1-ease(at));
    l.armL.rotation.x-=force;
  }else if(id==='tauren'){
    l.body.position.y-=.291*force;
    l.legL.rotation.x-=.624*force;
    l.shinL.rotation.x+=.683*force;
    l.body.rotation.x+=.274*force;
  }else{
    l.armL.rotation.x-=force*(id==='shaman'?1.595:1.026);
    l.armL.rotation.z-=force*.516;
    l.head.rotation.x-=force*.327;
    if(id==='deathknight')l.cape.rotation.x+=force*.539;
    if(l.spark){
      l.spark.visible=true;
      l.spark.scale.setScalar(max(l.spark.scale.x,force*1.382));
    }
  }
}

// Carry equipment at rest, then blend into the common contact poses. The
// body leads with the shield while the head stays trained down the lane.
function readyPose(data,amount,breath){
  const {limbs:l,rig,model,caster,type}=data;
  if(rig==='archer'){
    const bow=model==='archer'||data.championBow;
    l.body.rotation.y+=(bow?.24:.12)*amount;
    l.armL.rotation.x-=(bow?.26:.54)*amount;
    l.handL.rotation.x+=(bow?.38:.54)*amount;
    l.handL.rotation.z+=(bow?.44:.1)*amount;
    l.elbowR.rotation.x-=.36*amount;
  }else if(caster){
    // Spellcasters read from the off hand or cradle their magic.
    if(type==='ghost'){
      l.armL.rotation.z-=.34*amount;
      l.armR.rotation.z+=.23*amount;
      l.body.rotation.y+=.126*amount;
    }else{
      const book=rig==='priest';
      l.elbowL.rotation.x-=(book?.43:.19)*amount+.083*breath;
      l.handL.rotation.x+=(book?.38:.17)*amount;
      l.armL.rotation.y+=(book?.28:.1)*amount;
      l.body.rotation.y-=.115*amount;
    }
  }else if(rig==='footman'||rig==='skeleton'||rig==='spearman'||rig==='paladin'){
    const guard=rig==='footman',pike=rig==='spearman';
    l.body.rotation.y+=(guard?.235:.125)*amount;
    l.armL.rotation.x-=(guard?.355:.223)*amount;
    l.handL.rotation.x+=(guard?.337:.21)*amount;
    l.handL.rotation.y-=(guard?.52:.32)*amount;
    l.handR.rotation.z-=(pike?.19:.22)*amount;
    l.handR.rotation.x+=(guard?.225:pike?-.168:-.088)*amount;
  }else if(type==='mounted'){
    l.armR.rotation.z+=.153*amount;
    l.handR.rotation.z-=.32*amount;
    l.handL.rotation.y-=.325*amount;
  }else if(model==='monk'){
    l.body.rotation.y+=.255*amount;
    l.elbowR.rotation.x-=.84*amount;
    l.armR.rotation.y-=.35*amount;
    l.elbowL.rotation.x-=.412*amount;
  }else if(rig==='ironmaw'||rig==='tauren'||rig==='abomination'){
    l.armR.rotation.z+=.17*amount;
    l.armL.rotation.z-=.17*amount;
    l.body.rotation.y+=.11*amount;
  }
}

// The lead hoof and stirrups stay on the existing stride clock. Lower the
// mount's head into a run and have the rider lean out of the saddle at contact.
function chargePose(l,amount,walk,{windup,strike,follow},lance){
  const run=amount*max(walk,windup+strike);
  const thrust=amount*strike,settle=amount*follow;
  l.beast.rotation.x+=.32*run-.16*settle;
  l.beast.position.z+=.19*run;
  l.tail.rotation.x+=.26*run;
  l.body.rotation.x+=.33*run-.11*settle;
  l.body.position.y-=.12*run;
  l.body.position.z+=.15*thrust;
  if(lance){
    // Couch the lance on the way in. The torso lean must not dip its point.
    aimShaft(l,run,max(.35,strike),[-.42,-.12],[-.06,.94],{
      pitch:l.body.rotation.x+l.horse.rotation.x,yaw:l.body.rotation.y+.281,lift:-.05});
  }else{
    l.armR.rotation.x-=.22*run;
    l.armR.rotation.y+=.31*run;
    l.handR.rotation.x+=.54*run-.78*thrust;
  }
  l.armL.rotation.x-=.32*run;
  l.handL.rotation.x+=.17*run;
}

// Keep the feet, targeting ring and world position fixed. The torso catches
// the force first and the shield comes back down as the fighter recovers.
function defend(data,m,hit){
  const {limbs:l,heavy,hasShield}=data;
  const {force=1,front=1,side=0,blocked=false}=m.impact||{};
  if(hasShield){
    const guard=max(m.guard||0,ease(front)*ease(m.hit));
    l.armL.rotation.x-=.64*guard;
    l.elbowL.rotation.x+=.08*guard;
    l.handL.rotation.x+=.47*guard;
    l.armL.rotation.z+=.22*guard;
    l.handL.rotation.y+=(.19+.4*side)*guard;
    l.body.position.y-=.074*guard;
  }
  if(!hit)return;
  const b=l.body||l.horse;
  const resistance=heavy||l.horse||l.weapon ? .65 : 1;
  // Recoil travels through the shoulder and then the helmet. Let the
  // torso spring back a little ahead of loose equipment at the end.
  const age=1-m.hit;
  const delayed=ease((age-.11)/.26)*ease((1-age)/.51);
  const spring=ease((age-.36)/.29)*ease((1-age)/.35);
  const weight=force*(blocked?.36:1)*resistance;
  const kick=(hit-.29*spring)*weight;
  b.position.z-=.16*kick*front;
  b.position.x-=.16*kick*side;
  b.rotation.x-=.29*kick*front;
  b.rotation.z+=.32*kick*side;
  b.rotation.y-=.14*kick*side;
  if(l.head){
    l.head.rotation.x+=(.16*kick-.21*delayed*weight)*front;
    l.head.rotation.z+=(.24*delayed*weight-.165*kick)*side;
  }
  if(l.elbowR){
    const jolt=weight*delayed;
    l.elbowR.rotation.x-=.183*jolt;
    l.armR.rotation.z+=.124*jolt*front;
    l.handR.rotation.x+=.207*jolt;
    if(!hasShield)l.elbowL.rotation.x-=.121*jolt;
  }
  if(l.cape&&data.model!=='engineer')l.cape.rotation.z-=.32*delayed*weight*side;
  if(l.plume)l.plume.rotation.x+=.29*delayed*weight*front;
}

function fighter(data,u,t,gait,walk,idle,pose,down,length,turn,alert,attackIndex) {
  const {limbs:l,type,rig:id,heavy,caster}=data;
  const {windup:w,strike:k,strength:a,drive,follow}=pose;
  const ghoul=id==='ghoul',monk=data.model==='monk',mounted=type==='mounted',ghost=type==='ghost';
  const stride=-cos(gait-.22)*walk;
  const weight=sin(gait)*walk,roll=sin(gait-.18)*walk;
  const stun=u.stunTime>0?.246:0;
  const melee=!caster&&id!=='archer'&&id!=='headhunter'&&data.model!=='drummer';
  const style=meleeStyle(data.model,attackIndex);
  const alternate=attackIndex%2===0;
  const p=u.motion.attack;
  const accent=sin(data.phase*1.38+(alternate?1.43:0));
  const close=melee&&!mounted?(u.motion.tight||0):0;
  // The hips lead the shoulders on a step. Start planting the front boot
  // before the weapon arrives and hold it there through the follow-through.
  const step=melee?ease((p-.175)/.25)*(1-ease((p-.575)/.315)):0;
  const rise=sin(gait-.18)**2;
  const hips=ghoul?walk*(.104*rise-.062):-.026+walk*((heavy?.085:.107)*rise-.123);
  const brace=alert*(1-a)*(1-.72*walk), shift=brace*(.5+.5*sin(t*4.1+data.phase));
  const sink=(heavy?.115:.076)*w+.069*drive+.056*follow+down*.33+.075*brace+.034*shift;
  // Commit the whole body to a blow: sink and coil over the back leg, then
  // drop onto the lead foot and stay low before coming back to the guard.
  const power=melee&&!mounted?(giants.has(data.model)?.3:id==='spearman'?.6:heavy?1.35:ghoul?.45:1.4)*(1-.3*close):0;
  const hunt=id==='headhunter'?1:0;
  const plant=alert*(ghost||mounted?0:1);
  const lean=(heavy?.087:.064)*weight+.098*step-.067*w;
  const dip=power*(.07*w+.13*drive+.05*follow)+hunt*(.05*w+.13*drive);
  if(mounted){
    mount(l,t,gait,walk,idle,pose,down,id==='raider',length);
    // Absorb the mount's rise in the saddle, a fraction of a beat later.
    l.body.position.y+=walk*(.05+.044*cos(2*gait-.78));
  }
  else if(!ghost)for(const d of sides){
    const s=side(d),hip=l['leg'+s];
    const lead=d<0?step:0;
    hip.position.x-=.51*lean;
    hip.position.y+=hips-sink-dip;
    hip.position.z+=(.131-.058*close)*step-.058*w+.024*brace;
    stepLeg(hip,l['shin'+s],l['boot'+s],gait+(d>0?PI:0),walk,length,
      ghoul?.224:heavy?.228:.256,-d*(.124+.1*plant)+(.226+.17*power+.2*hunt)*lead,d*(heavy?.115:.054)+d*.05*plant,lead);
  }
  const sway=idle*.021+roll*(heavy?.081:.063);
  const breath=idle*(1-.73*walk)*(1-a);
  l.body.position.x-=lean+.035*breath+.034*shift;
  l.body.position.y+=.09*power*w+(mounted||ghost?0:hips)+breath*.033-sink-dip-(ghoul?.072:0);
  // Keep the helmets apart at close range. Extend from the shoulder
  // and hips instead of moving the whole model through an opponent.
  l.body.position.z+=-.139*w+(.192-.172*close)*drive+.041*follow+.042*brace;
  l.body.rotation.set((monk?.13:ghoul?.629:heavy?.227:.071)+walk*(heavy?.15:mounted?.113:.21)-w*(.217+.13*power+.2*hunt)
      +drive*(.176-.19*close+.25*power+.42*hunt)+follow*(.055+.1*power)+stun+down*.422+.058*brace
      -.024*breath+(mounted?-.83*l.horse.rotation.x:.033*sin(2*gait-.58)*walk),
    stride*.161+(w*.314-drive*.269),sway-.165*turn+.082*accent*drive);
  if(l.plume)l.plume.rotation.set(idle*.095+sin(gait*2-.98)*.19*walk-w*.217+k*.346+follow*.187,0,
    .105*stride+.17*turn);
  if(data.model==='engineer'){
    // The boiler is strapped to the back, not a trailing cloak.
    l.cape.rotation.x=.05;
  }else if(l.cape){
    l.cape.rotation.set(.235+walk*(.37+.094*sin(gait*2-1.42))+.076*sin(3.89*t+data.phase)+.18*k+.27*follow-sway,
      -.174*walk*cos(gait-.84)-.24*turn,.08*sin(t*2.52+data.phase));
  }
  l.armL.rotation.z=-.126;
  l.armR.rotation.z=.127;
  const ready=mounted?-.231:.073;
  const swing=((mounted?.06:heavy?.343:.435)*stride+.056*breath)*(1-a);
  grip(l,'L',ready-swing*.74-.463*a,-.442-.21*w,-.177*k);
  if(id==='archer'){
    // Bring the bow up, haul the string back to the cheek, hold a beat and
    // let go. The draw hand stays behind as the string snaps forward.
    const crossbow=data.model==='quarrel';
    const aim=ease(p/.17)*(1-ease((p-.6)/.38));
    const span=crossbow?.34:.74;
    const loose=1-ease((p-.405)/.035);
    // An arbalest is spanned after the shot. A bow is drawn for each arrow.
    const pull=crossbow?1:ease((p-.07)/.23);
    const spanned=p<.44?loose:p<1?ease((p-.6)/.22):1;
    const draw=span*(crossbow?spanned:aim*pull*loose);
    const kick=ease((p-.43)/.05)*(1-ease((p-.5)/.24));
    l.body.rotation.x=lerp(l.body.rotation.x,.03-.07*kick,aim);
    l.body.rotation.y=lerp(.11*stride,crossbow?.3:.62,aim);
    grip(l,'L',-.337-swing*.52-(crossbow?1.216:1.36)*aim,-.078+.771*aim,.055-(crossbow?.104:.23)*aim);
    l.armL.rotation.order=l.armR.rotation.order='YXZ';
    l.armL.rotation.y=(crossbow?-.074:-.3)*aim;
    l.armL.rotation.z=lerp(-.126,0,aim);
    l.handL.rotation.y=-(l.body.rotation.y+l.armL.rotation.y)*aim;
    l.handL.rotation.x-=.13*kick;
    l.armL.position.z-=(crossbow?.13:.05)*kick;
    grip(l,'R',-.145+swing,-.062,.44);
    // Follow the string with the other hand, in the bow's own space.
    for(const joint of [l.armL,l.elbowL,l.handL])joint.updateMatrix();
    const held=crossbow?.12:span*aim*pull;
    nock.set(0,0,-.315-held-.1*kick).applyMatrix4(l.handL.matrix)
      .applyMatrix4(l.elbowL.matrix).applyMatrix4(l.armL.matrix).sub(l.armR.position);
    const across=Math.hypot(nock.x,nock.z);
    const [shoulder,elbow]=reach(l.armR,l.elbowR,l.handR,nock.y,across);
    // Reach back to the quiver for the next arrow once the shot is away.
    const fetch=crossbow?0:ease((p-.52)/.12)*(1-ease((p-.7)/.16));
    l.armR.rotation.y=lerp(0,Math.atan2(nock.x,nock.z),aim);
    l.armR.rotation.z=lerp(.127,0,aim)+.24*fetch;
    l.armR.rotation.x=lerp(l.armR.rotation.x,shoulder,aim)-1.5*fetch;
    l.elbowR.rotation.x=lerp(l.elbowR.rotation.x,elbow,aim)-.5*fetch;
    l.arrow.position.z-=draw;
    const bend=Math.atan2(draw,.851);
    l.upperString.rotation.x=bend;
    l.lowerString.rotation.x=-bend;
    l.upperString.scale.y=l.lowerString.scale.y=1/cos(bend);
    l.arrow.visible=p<.44||p>.792;
    l.arrow.scale.setScalar(p<.44?1:ease((p-.792)/.13));
  }else if(caster){
    const lift=id==='necromancer'?1.32:id==='shaman'?.85:1.079;
    l.body.rotation.y=.068*stride+w*.201-drive*.308;
    l.armL.rotation.z=-.19-w*.676-k*.293;
    l.armR.rotation.z=.197+w*.414;
    // Rest a tall focus clear of the face and square it up during the cast.
    const longGrip=!ghost||data.model==='reaper';
    grip(l,'R',swing*.447-lift*w-.681*k,-.29-.45*w+.16*k,.14-.372*w+(ghost?.322:.832)*k,0,longGrip?-.44*(1-k):0);
    grip(l,'L',-swing*.41-.413-w*.281-1.027*k,-.211-w*.917+.221*k,.15);
    // Draw a spell up and across the body, then let the free hand turn out.
    const arc=alternate?-1:1;
    l.armR.rotation.y+=arc*(.264*w-.141*k-.225*follow);
    l.handL.rotation.z-=arc*(.282*w-.329*k);
    l.armL.rotation.x+=.23*follow;
    l.elbowR.rotation.x-=.274*follow;
    l.spark.visible=a>.001;
    l.spark.rotation.y=t*5;
    l.spark.scale.setScalar(1.17*a);
    // Rise into the spell, then fall in behind it with the cloak streaming.
    const surge=ghost?.6:1;
    l.body.position.y+=surge*(.12*w-.06*drive);
    l.body.rotation.x+=surge*(-.1*w+.21*drive+.12*follow);
    l.body.position.z+=.1*surge*drive;
    if(l.cape)l.cape.rotation.x+=.42*drive+.24*follow;
    if(ghost)l.body.rotation.z+=.171*sin(t*2.91+data.phase);
  }else if(id==='spearman'||id==='headhunter'){
    const thrower=id==='headhunter';
    grip(l,'R',swing*.304+(thrower?-1.94:.534)*w-1.239*k,-.068-(thrower?1.028:.191)*w+.338*k,
      .295+(thrower?-1.461:.211)*w+(thrower?1.284:.99)*k);
    l.armR.position.z+=.294*k-.2*w;
    l.armR.rotation.z+=.329*w;
    l.armR.rotation.y+=(alternate?-.18:.18)*(w-follow);
    l.elbowR.rotation.x-=.31*follow;
    l.handR.rotation.x+=.196*follow;
    if(thrower){
      l.dart.visible=u.motion.attack<.44||u.motion.attack>.684;
      l.dart.scale.setScalar(u.motion.attack<.44?1:ease((u.motion.attack-.684)/.16));
    }
  }else if(ghoul){
    l.armL.rotation.z=-.266-.576*w;
    l.armR.rotation.z=.266+.522*w;
    const claw=.976*w+.583*k,rake=.317*w+.958*k;
    grip(l,'R',-1.029+swing-(alternate?rake:claw),-.139,.544);
    grip(l,'L',-1.067-swing-(alternate?claw:rake),-.1,.544);
    l.armR.position.z+=alternate?-.21*k:.19*k;
    l.armL.position.z+=alternate?.19*k:-.21*k;
    l.body.rotation.y=(alternate?-1:1)*(.208*w-.31*drive-.217*follow)+.095*stride;
    if(!monk){
      l.body.rotation.x+=.24*walk+.13*walk*sin(2*gait-.4)-.42*w+.2*(1-close)*drive;
      l.body.position.y+=.12*w-.1*drive;
      for(const s of ['L','R'])l['arm'+s].rotation.x-=.3*walk-.2*walk*sin(2*gait-.4);
    }
    if(monk)l.head.position.z-=.24;
    else l.head.position.z+=.21*k-.29*close*drive;
  }else{
    const cleave=['grunt','ironmaw','abomination','blademaster','raider'].includes(id);
    const smash=style===2,reverse=style<0,reach=mounted?.209:0;
    const arc=cleave?1:.74;
    // A return cut starts across the chest. The previous motion ends in
    // the same guard as the next one, even if a target changes in between.
    if(reverse){
      l.body.rotation.y=stride*.161-.798*w-.243*drive+.34*follow;
      l.armL.rotation.z-=.29*w;
      l.armL.rotation.x+=.29*w;
    }else if(smash){
      l.body.rotation.y+=.124*w-.092*drive;
      l.body.rotation.z+=(alternate?-.113:.113)*(w-k);
      if(data.model==='mogran')l.body.rotation.y+=.329*w-.44*k;
    }else l.body.rotation.y+=arc*(.204*w-.185*drive-.269*follow);
    if(!smash&&!twins.has(data.model))l.body.rotation.y+=(reverse?-.22:.34)*w*min(1,power)-(reverse?-.12:.2)*drive*min(1,power);
    if(mounted)l.body.rotation.x+=.14*drive-.14*w;
    l.armR.rotation.order='YXZ';
    l.armR.rotation.z+=w*(reverse?-.18:smash?.541:arc)+k*(cleave?.287:.088);
    l.armR.rotation.y+=reverse?-.195*w-.22*k+.285*follow:.24*w-.06*k-arc*.264*follow;
    l.armR.position.z+=.076*drive-.146*close*k+(reverse?.089*w:0);
    // Bend the wrist late. The edge carries on past contact as the elbow
    // recoils, tracing a loop instead of rewinding the windup pose.
    const rollGrip=reverse?.77*w-.24*follow:-(smash?.301:1.143)*w+.254*k+.121*follow;
    grip(l,'R',ready+swing+(reverse?-1.137:.566)*w-1.741*k+.107*accent*k+.28*follow,
      -.371-(reverse?.217:1.674)*w+.697*k-.524*follow,
      .18+(reverse?.67:smash?-1.12:-.773)*w+(smash?1.447:1.127)*k+reach+.387*follow+.108*accent*k,
      (reverse?.282:-.151)*follow,-.155+rollGrip);
    if(id==='ironmaw')grip(l,'L',-swing-.862*w-1.139*k,-.273,.216-.679*w+1.328*k,0,.277);
    if(twins.has(data.model)){
      // The second blade crosses the first a moment later.
      const {windup,strike}=attackPose(p<1?(p-.09)/.91:0);
      grip(l,'L',ready-swing*.74+.45*windup-1.5*strike,-.442-1.15*windup+.55*strike,
        data.model==='vargul'?.1-.42*windup+.02*strike:.12-.6*windup+1.15*strike,0,.62*windup-.35*strike);
      l.armL.rotation.z-=.62*windup-.2*strike;
      l.armL.rotation.y+=.3*strike;
    }
    if(smash)l.body.position.y+=.178*w-.087*k-.062*follow;
  }
  readyPose(data,(1-a)*(1-down)*(1-walk*.48),breath);
  if(brace){
    // Keep weapons presented while a target is nearby, between attacks.
    const armed=brace+.19*shift;
    l.armR.rotation.x-=(ghoul?.192:caster?.229:.311)*armed;
    l.elbowR.rotation.x-=(caster?.099:.174)*armed;
    l.handR.rotation.x+=(melee?.672:.418)*armed;
    l.armL.rotation.x-=(data.hasShield?.328:.213)*armed;
    l.handL.rotation.x+=.245*armed;
    l.body.rotation.y+=.09*shift;
  }
  // Long weapons, drums and bare fists set the arms last, so the ordinary
  // guard cannot tip a spear off its line.
  if(id==='spearman'||data.model==='crusader')thrustPose(data,p,alert,walk,mounted?0:close);
  else if(id==='headhunter'&&data.model!=='razka')throwPose(data,p);
  else if(data.model==='drummer')drumPose(data,p,alternate);
  else if(slammers.has(data.model))slamPose(data,p);
  else if(monk)punchPose(data,p,alternate,alert,walk,close);
  // Secondary motion follows the same release clock as each weapon.
  if(l.pennant){
    l.pennant.rotation.set(-.385+.119*idle-.362*k,.106+.194*sin(4*t)+.548*drive,.173*walk-.364*w+.177*follow);
  }else if(l.flail){
    // The ball hangs clear of the shield, winds up above the gauntlet and
    // extends ahead of the handle through the hammer's impact.
    l.flail.rotation.set(-.36+.211*stride+.139*idle-1.981*w+2.45*k+1.38*follow,0,.462-.492*k);
  }else if(data.model==='razka'){
    l.handL.rotation.x+=.723*k-.675*w;
    l.armL.rotation.z-=.288*w;
  }else if(data.model==='skadi'){
    l.handR.rotation.z+=.17*w-.118*k;
  }else if(data.model==='vesper'||data.model==='ilyra'){
    l.armL.rotation.y+=.813*w;
    l.armL.rotation.x-=.384*a;
  }
  // Counter the shoulders after each attack style has set its final yaw.
  l.head.rotation.set(-.063-breath*.052-(monk?.06:ghoul?.481:heavy?.164:0)+.52*down+stun-.037*walk*sin(gait*2-.45),
    -.74*l.body.rotation.y+.108*sin(t*1.62+data.phase)*(1-a)*(1-alert)+.31*turn,-.56*sway-.067*k*accent);
  // The wrists trail the arms, then settle as the grip firms up for a hit.
  const lag=(1-a)*(.104*walk*sin(gait-.49)+.04*breath);
  l.handR.rotation.x+=lag;
  l.handL.rotation.x-=lag;
  if(walk){
    const curl=walk*(1-a);
    l.elbowR.rotation.x-=curl*(.087+.131*cos(gait-.72));
    l.elbowL.rotation.x-=curl*(.087-.131*cos(gait-.72));
  }
}

// Each build dies in its own way. Light troops are thrown off their feet,
// heavies buckle, sway and topple, and mounts go down on their side. All of
// them hit the ground, bounce once and lie still before they fade.
function fallPose(root,data,m,phase){
  const {limbs:l,type}=data,{front,side}=m.fall,t=m.death;
  const heavy=(data.heavy||data.legendary)&&type!=='flying';
  const mounted=!!l.horse,air=type==='flying';
  const recoil=sin(PI*min(1,t/.26)),lag=heavy?.24:mounted?.1:0;
  const land=heavy?.6:mounted?.48:.44;
  // Accelerate into the ground instead of easing onto it.
  const f=min(1,max(0,(t-lag)/(land-lag))),fall=f*f*(1.6-.6*f);
  const bounce=t>land?sin(PI*min(1,(t-land)/.14)):0;
  const angle=1.46*fall-.11*bounce+.1*recoil*(1-fall);
  let lift=.12*fall;
  if(mounted){
    const roll=side||(sin(phase)>0?1:-1);
    root.rotation.z=(roll>0?1:-1)*angle*.98;
    root.rotation.x=.24*sin(PI*fall);
    lift=.3*fall;
    if(l.body){
      // The rider is pitched out of the saddle.
      l.body.position.y+=.3*sin(PI*fall)-.1*fall;
      l.body.position.z+=.34*fall;
      l.body.rotation.x+=.6*fall;
    }
  }else if(air){
    // Wings fold, the nose drops and it rolls onto its back in the air.
    root.rotation.x=.7*sin(PI*fall)-.15*recoil;
    root.rotation.z=(sin(phase)>0?1:-1)*2.75*fall;
    lift=.62*fall;
  }else{
    // Heavies pitch onto their face when struck from the front.
    const way=heavy?-1:1;
    root.rotation.x=-angle*front*way;
    root.rotation.z=angle*(side*way+.15*sin(phase));
    if(!heavy)lift+=.34*sin(PI*min(1,t/land));
    if(heavy)lift+=.5*fall;
    // Straighten the fighting crouch, so the body ends up flat.
    else l.body.rotation.x-=fall*max(0,front)*(data.rig==='ghoul'?1.15:.62);
    root.rotation.y+=(heavy?.12:.55)*sin(phase*3)*fall;
  }
  const knees=heavy?ease(t/.3):ease(t/.2)*.6,limp=ease(t/land);
  for(const [leg,shin,d] of [['legL','shinL',-1],['legR','shinR',1]])if(l[leg]&&!mounted){
    l[leg].rotation.x-=.5*knees*(1-.5*fall)+.18*d*limp;
    l[shin].rotation.x+=.8*knees*(1-.6*fall);
  }
  if(l.head){l.head.rotation.x+=.34*recoil-.3*limp*(heavy?-1:1);l.head.rotation.z+=.2*sin(phase)*limp;}
  if(l.armL){l.armL.rotation.z-=.5*recoil+.95*limp;l.armL.rotation.x-=.5*limp*(1-.4*bounce);}
  if(l.armR){l.armR.rotation.z+=.4*recoil+.8*limp;l.armR.rotation.x-=.7*limp*(1-.4*bounce);}
  return lift;
}

// Engines jolt, drop onto a broken axle and settle. Spiders flip onto their
// backs and fold their legs.
function wreckPose(root,data,m,phase){
  const l=data.limbs,t=m.death,way=sin(phase)>0?1:-1;
  const f=min(1,max(0,(t-.1)/.34)),fall=f*f*(1.6-.6*f);
  const bounce=t>.44?sin(PI*min(1,(t-.44)/.16)):0;
  if(data.type==='spider'){
    root.rotation.z=way*(2.95*fall-.16*bounce);
    const curl=ease((t-.3)/.35),twitch=curl*(1-ease((t-.6)/.2))*sin(t*46);
    for(const s of ['L','R'])for(let i=0;i<4;i++){
      const d=s==='R'?1:-1;
      l['leg'+s+i].rotation.z+=d*(.35*curl+.09*twitch);
      l['tip'+s+i].rotation.z-=d*(.75*curl+.12*twitch);
    }
    return 1.5*fall+.5*sin(PI*f);
  }
  root.rotation.z=way*(.34*fall-.07*bounce);
  root.rotation.x=.2*fall-.05*bounce-.1*sin(PI*min(1,t/.2));
  const broken=way>0?['wheelRF','wheelLB']:['wheelLF','wheelRB'];
  for(const [i,name] of broken.entries())if(l[name]){
    l[name].rotation.z+=way*(i?-.5:.95)*fall;
    l[name].position.x+=way*(i?-.2:.34)*fall;
  }
  if(l.weapon)l.weapon.rotation.x+=.5*fall-.12*bounce;
  return .16*sin(PI*min(1,t/.24));
}

// The simulation owns the attack clock. Both the guide and the battlefield
// evaluate this pose at contact (.44), even at accelerated playback speeds.
export function animateUnit(root,unit,time,reduced=false) {
  const data=root.userData,{limbs:l,type,rig:id,baseScale}=data;
  const m=unit.motion||{delta:0,walk:unit.action==='walk'?1:0,speed:unit.speed||2,attack:Infinity,hit:0,death:unit.action==='dead'?1:0,spawn:1};
  if(unit.id&&Number.isFinite(m.travel)&&data.gaitId!==unit.id){
    data.gaitId=unit.id;
    data.phase=2*PI*gaitOffset(unit.id);
    data.stridePhase=undefined;
    data.walkBlend=undefined;
  }
  const phase=data.phase;
  const t=reduced?0:time,dt=reduced?0:m.delta||0;
  const desired=unit.stunTime>0||m.death?0:m.walk;
  data.walkBlend=lerp(data.walkBlend??desired,desired,1-Math.exp(-dt*(desired>data.walkBlend?24:18)));
  const walk=reduced?0:data.walkBlend;
  const length=strideLength(data);
  // Battlefield travel is measured between displayed samples. The guide
  // marches in place, so there we derive travel from the preview speed.
  const travel=reduced?0:(m.distance??(dt*(m.speed||0)*walk))/baseScale;
  const previous=data.stridePhase??phase;
  const absolute=!reduced&&Number.isFinite(m.travel);
  data.stridePhase=absolute?phase+m.travel/baseScale*PI/length:previous+travel*PI/length;
  const step=Math.floor(data.stridePhase/PI);
  const consecutive=!absolute||Math.abs((data.stridePhase-previous)*length/PI-travel)<.001;
  data.pushOff=walk>.65&&consecutive&&step!==Math.floor(previous/PI)
    ? (step%2?l.bootL||l.footLB:l.bootR||(data.legendary?l.footRB:l.footRF)) : null;
  data.wheelAngle=absolute?m.travel/baseScale/.578:(data.wheelAngle||0)+travel/.578;
  const gait=data.stridePhase,pose=attackPose(m.attack),{windup:w,strike:k}=pose;
  const breath=t*(2.39+.19*cos(phase))+phase;
  const idle=.82*sin(breath)+.18*sin(breath*2-.69);
  const hit=reduced?0:ease((1-m.hit)/.22)*ease(m.hit/.78),down=ease(m.death/(m.fall?.55:1));
  const turn=reduced?0:(m.turn||0)*(1-down);
  const alert=reduced||unit.stunTime>0?0:(m.ready||0)*(1-down);
  const attackIndex=m.attackIndex||unit.attacks||1;
  for(const joint of data.joints){
    joint.position.copy(joint.userData.restPosition);
    joint.rotation.set(0,0,0);
  }
  let y=0;
  if(data.siegeKit)engineMotion(data,walk,idle,m.attack,pose,down);
  else if(data.legendary)y=legendMotion(data,t,gait,walk,idle,pose,down,turn,length,stepLeg);
  else if(type==='flying'){
    y=flyer(l,data.model,t,walk,pose,down,phase);
    l.body.rotation.z-=.38*turn;
    l.head.rotation.y+=.27*turn;
  }
  else if(type==='beast'){
    mount(l,t,gait,walk,idle,pose,down,true,length);
    l.horse.position.z+=k*(data.model==='nightcat'?.57:.32);
    l.horse.rotation.x-=w*(data.model==='nightcat'?.25:.45);
    if(data.model==='nightcat'){
      // Spring with all four paws off the ground and land on the bite.
      const p=m.attack,leap=ease((p-.27)/.1)*(1-ease((p-.42)/.13));
      y=.46*leap;
      l.horse.rotation.x+=.12*leap;
      for(const s of ['L','R']){
        l['hoof'+s+'F'].rotation.x-=.72*leap;l['hock'+s+'F'].rotation.x+=.18*leap;
        l['hoof'+s+'B'].rotation.x+=.66*leap;
      }
    }
  }
  else if(type==='spider')crawler(l,gait,walk,idle,w,k,down);
  else if(type==='siege')siege(l,id,data.model,t,walk,data.wheelAngle,m.attack,w,k,down);
  else{
    fighter(data,unit.motion?unit:{...unit,motion:m},t,gait,walk,idle,pose,down,length,turn,alert,attackIndex);
    if(type==='ghost')y=.495+idle*.17+.285*w;
    else if(id==='ghoul'&&data.model!=='monk'&&data.model!=='spore'){
      // Spring up with both claws and come down on the target. On the move
      // it bounds from its hands to its feet.
      const p=m.attack;
      y=.34*ease((p-.2)/.13)*(1-ease((p-.35)/.09));
    }
  }
  if(l.horse){l.horse.rotation.z-=.098*turn;l.beast.rotation.y+=.23*turn;}
  if(!reduced&&!down){
    if(type==='mounted'&&m.charge)chargePose(l,min(1,m.charge),walk,pose,data.model==='crusader');
    if(hit||m.guard||m.hit)defend(data,m,hit);
  }
  if(l.armL&&!data.legendary&&!reduced&&m.ability>=0&&m.ability<1&&!down)gesture(l,id,m.ability);
  root.rotation.order='YXZ';
  root.rotation.x=0;
  const rigid=type==='siege'||type==='spider';
  root.rotation.z=down*(type==='siege'?-.355:type==='spider'?-.171:-1.249);
  let ground=.119,rest=ease((m.death-.8)/.2);
  if(down&&!reduced&&m.fall&&!rigid){
    ground=fallPose(root,data,m,phase);
    y*=1-ease(m.death/.5);
  }else if(rigid&&down&&!reduced&&m.fall)ground=wreckPose(root,data,m,phase);
  root.position.y=(m.fall&&!reduced?y+ground:lerp(y,ground,down))-(m.fall&&!reduced?1.15:.595)*rest*(m.death?1:0);
  root.scale.setScalar(baseScale*(.846+.154*m.spawn)*(1-(m.death?rest:0)*(m.fall&&!reduced?.25:.783)));
}
