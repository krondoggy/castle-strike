import { equip } from './regalia.js';
import { specialPose } from './gestures.js';
import { CAST_LIFE, WINDUP, paintCast, paintWindup } from './ability-effects.js';
import { LESSONS } from './specials.js';
import { createUnitModel, animateUnit } from '../src/unit-models.js';
import { miniature } from '../src/figure-view.js';
import { ease, lerp } from '../src/render-motion.js';

// Allow a complete turn through the longest swing, the tips of both tusks
// and the high halo. Keep a single lens throughout the attack.
export const legendFrames={
  colossus:{height:5.3,width:6.52,baseline:.859,angle:.57},
  mammoth:{height:6.93,width:9.41,baseline:.858,angle:.752},
  titan:{height:7.84,width:12.19,baseline:.871,angle:.362},
  worldtree:{height:6.72,width:7.59,baseline:.862,angle:.356},
  leviathan:{height:8.77,width:9.72,baseline:.668,angle:.645},
  archon:{height:7.55,width:10.23,baseline:.91,angle:.306},
};

// A separate clock lets players inspect the game rig while the match is paused.
export function createDisplay(dialog,canvas,buttons,listen){
  let draw,playCue=false,lesson=0,promoted=false;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let action='attack',angle=-.51,drag=null;
  let figure,card,request,last=0,elapsed=0,clock=0,dirty=true;
  let transition,scale;
  function paint(now){
    if(!dialog.open)return;
    request=requestAnimationFrame(paint);
    if(!dirty&&reduce.matches&&action==='idle')return;
    const dt=last?Math.min(.08,(now-last)/1000):0;
    last=now;elapsed+=dt;clock+=dt;dirty=false;
    const {baseScale,type}=figure.userData;
    const flying=type==='flying',riding=type==='mounted',siege=type==='siege';
    const duration=Math.max(.85,Math.min(1.43,card.attackSpeed*.76));
    const progress=(elapsed%(duration+.77))/duration;
    const march=action==='march';
    figure.rotation.y=angle;
    animateUnit(figure,{attacks:2,motion:{
      delta:dt,walk:march?1:0,speed:card.speed,death:0,spawn:1,hit:0,
      attack:action==='attack'&&progress<1?progress:Infinity,
    }},clock,reduce.matches&&action==='idle');
    const special=action==='special',phase=elapsed%2.15-.46;
    if(special){
      specialPose(figure,phase);
      if(playCue&&phase>=0){listen(card.id,lesson);playCue=false;}
    }
    if(flying)figure.position.y-=2.64;
    // Leave room for the whole cast, including a raised staff or wingtip.
    const frame=legendFrames[card.id];
    const pitch=flying&&card.id!=='seraph'?.394:!frame&&siege||type==='spider'?.354:.205;
    const {caster,rig:model,heavy}=figure.userData;
    const tall=action==='attack'||special;
    const framing=frame?frame.height:flying?(tall?8:7.38):riding?(tall?5.98:5.38):
      siege?(card.id==='ballista'?3.91:card.id==='coil'?4.56:5.61):
      type==='spider'?4.19:type==='ghost'?(card.id==='reaper'&&tall?5.91:4.93):
      caster?(tall?5.24:4.36)+(promoted?.4:0):
      model==='headhunter'&&tall?5.29:model==='ghoul'?3.78:4.39;
    const baseline=frame?frame.baseline:flying?.68:siege?.83:type==='spider'?.72:heavy?.829:.888;
    const aspect=canvas.clientWidth/Math.max(canvas.clientHeight,1);
    const width=Math.max(320,Math.round(aspect*canvas.height));
    if(canvas.width!==width||!draw){
      canvas.width=width;
      draw=miniature(canvas,true);
    }
    const reach=flying?8.39:type==='spider'?5.63:siege?6.19:
      riding?(tall?9.4:6.1):tall?(model==='spearman'||model==='blademaster'?9.2:8.05):
      type==='beast'?5.9:caster||heavy?6.26:model==='paladin'?5.24:4.64;
    // On narrow touch screens the taller units can use more of the stage
    // when seen head-on. Keep space for wings throughout the turn.
    const stage=figure.userData.heroStage;
    const span=frame?frame.width:flying||type==='spider'?reach:reach*(.76+.24*Math.abs(Math.sin(angle)));
    const room=stage===3?1.12:stage===2?.55:0;
    const minimum=stage===3&&riding?6.95:room?5+room:0;
    scale=Math.min(canvas.height/(framing+room),width/Math.max(span,minimum))/baseScale*(special?.88:1);
    if(transition){
      // Blend articulated poses and framing, keeping drag rotation live.
      const remaining=1-ease(elapsed/.18);
      for(const {joint,rotation,position} of transition.joints){
        joint.updateMatrix();
        joint.quaternion.slerp(rotation,remaining);
        joint.position.lerp(position,remaining);
      }
      figure.position.y=lerp(figure.position.y,transition.y,remaining);
      scale=lerp(scale,transition.scale,remaining);
      if(!remaining)transition=null;
    }
    draw(figure,pitch,scale,canvas.height*baseline);
    if(special&&phase>=-WINDUP&&phase<CAST_LIFE){
      const source={x:width*.5,y:canvas.height*.55},d=Math.sin(angle)<0?-1:1;
      const target={x:source.x+d*width*.28,y:source.y+canvas.height*.09};
      const style=LESSONS[card.id]?.[lesson-1]?.style;
      const aid=lesson?style==='ward'||style==='heal':['priest','shaman','paladin','rain','druid','abbess','seraph','drummer','vigil','worldtree','archon'].includes(card.id);
      const size=Math.min(width*.098,canvas.height*.14);
      if(phase<0){
        if(!lesson&&!reduce.matches)paintWindup(canvas.getContext('2d'),card.id,1+phase/WINDUP,source,aid?null:target,size,p=>p);
      }else paintCast(canvas.getContext('2d'),{unitId:card.id,tier:lesson,lesson,style,source,
        targets:aid?[]:[target],allies:aid?[source]:[]},phase,size,p=>p,reduce.matches);
    }

  }
  function play(mode){
    transition=scale&&!reduce.matches?{
      y:figure.position.y,scale,
      joints:figure.userData.joints.map(joint=>(joint.updateMatrix(),{
        joint,rotation:joint.quaternion.clone(),position:joint.position.clone(),
      })),
    }:null;
    action=mode;elapsed=last=0;dirty=true;
    figure.userData.walkBlend=mode==='march'?1:0;
    for(const b of buttons.children)b.setAttribute('aria-pressed',b.dataset.pose===mode);
    cancelAnimationFrame(request);
    request=requestAnimationFrame(paint);
  }
  buttons.onclick=e=>{
    const pose=e.target.closest('[data-pose]')?.dataset.pose;
    if(pose){playCue=pose==='special';play(pose);}
  };
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,start:angle,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
    if(drag?.id===e.pointerId){angle=drag.start+(e.clientX-drag.x)*Math.PI*2/canvas.clientWidth;dirty=true;}
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onkeydown=e=>{
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();angle+=e.key==='ArrowRight'?.26:-.26;dirty=true;
    }
  };
  dialog.addEventListener('close',()=>{cancelAnimationFrame(request);drag=null;});
  function display(d,team,focus){
    lesson=0;
    promoted=focus?.rank>=2;
    playCue=dialog.open&&action==='special'&&!reduce.matches;
    card=d;figure=createUnitModel(d.model,team);equip(figure,focus||{});
    clock=0;scale=null;
    // Show the bow arm, the wingspan or the rider's profile on first sight.
    const {type,rig}=figure.userData;
    const spread=type==='flying'&&d.id!=='seraph';
    figure.userData.phase=spread?1.94:.4;
    angle=d.legendary?legendFrames[d.id].angle:d.hero&&type==='mounted'?.21:
      type==='mounted'||type==='beast'||type==='siege'?.839:
      rig==='archer'?-.595:spread?.52:
      d.id==='reaper'?.56:figure.userData.caster?.32:.468;
    canvas.parentElement.dataset.type=figure.userData.type;
    if(reduce.matches)action='idle';
    canvas.setAttribute('aria-label',d.name+' 3D model. Drag or use arrow keys to rotate.');
    play(action);
  }
  display.preview=tier=>{
    if(tier==='trait'){
      lesson=0;playCue=false;play('idle');return;
    }
    lesson=tier;
    playCue=true;
    play('special');
  };
  return display;
}
