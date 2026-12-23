const {sin,cos,PI}=Math;
const sides=[-1,1],side=d=>d<0?'L':'R';
export const leviathanRate=3.46;

// The walking engines use the same two-bone inverse kinematics as the
// regular army. Their mass comes from longer steps and an offset recovery.
export function legendMotion(data,t,gait,walk,idle,pose,down,turn,length,stepLeg){
  const {model:id,limbs:l,phase}=data;
  const {windup:w,strike:k,drive,follow}=pose;
  const b=l.body,h=l.head;
  const sway=sin(gait)*walk,sink=walk*(.065*cos(2*gait)-.083)-.49*down;
  b.rotation.z=-.065*sway-.104*turn;
  h.rotation.y=.142*turn+.048*idle;
  if(id==='leviathan'){
    const beat=t*leviathanRate+phase;
    b.rotation.x=.083*sin(beat)-.221*w+.241*k;
    b.rotation.z+=.088*sin(beat)-.178*turn;
    b.position.z+=.466*k-.166*w;
    h.rotation.x=.057*sin(beat+.33)-.176*w+.09*k;
    l.jaw.rotation.x=.214+.034*idle+.37*w+.53*k;
    l.tail.rotation.set(.367*sin(beat-.823)-.192*k,.32*cos(beat),.097*turn);
    l.fluke.rotation.set(.58*sin(beat-1.922),.369*sin(beat-.994),.191*cos(beat));
    for(const d of sides)l['wing'+side(d)].rotation.set(.174*cos(beat),d*(.238+.125*walk),d*(.047+.354*sin(beat)+.23*w-.26*k));
    return 3.87+.225*sin(beat-.434)+.27*w-.503*k;
  }
  if(id==='archon'){
    const beat=sin(t*2.58+phase);
    b.position.y+=.137*beat+.141*w;
    b.rotation.x=.122*walk-.136*w+.183*k;
    b.rotation.y=.36*w-.457*drive;
    l.halo.rotation.z=.168*idle;
    for(const d of sides){
      l['wing'+side(d)].rotation.set(.056*beat,d*(.093+.22*walk+.163*cos(t*2.58+phase)),d*(.098*beat+.235*w-.153*k));
      l['arm'+side(d)].rotation.set(-.214-.602*drive,0,d*(.384+.045*idle+.572*w));
    }
    l.lantern.rotation.z=-l.armL.rotation.z;
    l.lantern.rotation.x=-l.armL.rotation.x;
    l.blade.rotation.set(.407-.554*w+1.356*k,0,-.747+.164*k);
    return .22;
  }
  b.position.y+=sink+.039*idle;
  if(id==='mammoth'){
    for(const d of sides)for(const f of sides){
      const name=side(d)+(f>0?'F':'B'),hip=l['hoof'+name];
      hip.position.y+=sink;
      stepLeg(hip,l['hock'+name],l['foot'+name],gait+(f===d?0:PI),walk,length,.319,.135*f*d);
    }
    b.rotation.x=.037*sway+.138*w-.16*k;
    h.rotation.x=.061*idle+.41*w-.414*k;
    h.position.z+=.417*k;
    l.tower.rotation.z=.104*sway;
    l.trunk.rotation.x=.263*sin(t*2.58+phase)+.186*sway+.364*w-.941*k;
    l.curl.rotation.x=.389*sin(t*2.58+phase-.835)-.781*k;
    return 0;
  }
  for(const d of sides){
    const s=side(d),hip=l['leg'+s];
    hip.position.y+=sink;
    stepLeg(hip,l['shin'+s],l['boot'+s],gait+(d===1?PI:0),walk,length,.265,-.117*d,.087*d);
  }
  const swing=.281*cos(gait)*walk,rest=.051*idle;
  b.rotation.y=.127*sway;
  if(id==='colossus'){
    b.position.z-=.235*k;
    b.rotation.x=.061*walk-.102*k;
    l.armL.rotation.x=-swing-.229*w;
    l.armR.rotation.x=.22*swing-.143*w;
    l.weapon.rotation.x=-.13+rest-.058*k;
    l.weapon.position.z-=.792*k+.128*follow;
    l.wall.rotation.x=-l.armL.rotation.x;
    l.wall.rotation.y=-.443+.315*w;
  }else if(id==='titan'){
    b.rotation.y+=.61*w-.762*drive-.37*follow;
    b.rotation.x=.189+rest-.257*w+.284*k;
    h.rotation.x=-.176-.186*k;
    l.armL.rotation.x=-swing-.368*k;
    l.armR.rotation.set(swing-.684*w-.881*k,0,.233+.664*w);
    l.blade.rotation.x=.159+.488*w+1.567*k+.392*follow;
    l.blade.rotation.z=.054-.371*drive;
  }else{
    b.rotation.x=rest+.11*walk+.215*w-.171*k;
    h.rotation.z=-.045*idle+.051*sway;
    for(const d of sides){
      const p=l['arm'+side(d)];
      p.rotation.set(-.121+d*swing+.271*w-1.153*drive,0,d*(.142+.512*w));
      l['hand'+side(d)].rotation.x=-.221*w+.218*follow+.055*idle;
    }
  }
  return 0;
}

// Additional larger special gestures. The impact remains on the cast tick.
export function legendCast(l,id,w,k,a,spin){
  const b=l.body;
  if(id==='colossus'){
    b.position.y-=.273*w;
    l.weapon.rotation.x-=.43*w+.13*k;
    l.weapon.position.z-=.865*k;
    l.wall.rotation.y+=.653*a;
  }else if(id==='mammoth'){
    b.position.z+=.394*k;
    l.head.rotation.x+=.315*w-.5*k;
    l.trunk.rotation.x-=1.052*k;
    l.curl.rotation.x-=.991*k;
  }else if(id==='titan'){
    l.head.rotation.x+=.562*w-.337*k;
    b.rotation.y+=.614*w-.816*k;
    l.armL.rotation.x-=1.516*k;
    l.blade.rotation.z+=.91*a;
  }else if(id==='worldtree'){
    b.position.y+=.26*k-.396*w;
    for(const d of sides)l['arm'+side(d)].rotation.z+=d*1.693*k;
    l.head.rotation.x-=.185*k;
  }else if(id==='leviathan'){
    l.jaw.rotation.x+=.667*a;
    b.rotation.x+=.529*k-.367*w;
    l.tail.rotation.x+=.47*sin(PI*2*spin);
    for(const d of sides)l['wing'+side(d)].rotation.z+=d*(.659*w-.408*k);
  }else{
    l.halo.rotation.z+=PI*spin;
    l.armL.rotation.z-=1.149*a;
    l.lantern.rotation.z+=1.149*a;
    l.armR.rotation.x-=1.39*k;
    for(const d of sides)l['wing'+side(d)].rotation.z+=d*.397*a;
  }
}
