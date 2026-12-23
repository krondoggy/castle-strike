// Canvas art for the exchange of blows: the windup, the guard, a parry and
// a dodge. Timing cues are drawn on the ground around the target, where the
// player is already looking.
const TAU=Math.PI*2;
const clamp01=n=>Math.max(0,Math.min(1,n));
function ground(c,v,x,z,r,color,width,from=0,to=TAU){
  c.beginPath();c.ellipse(v.x(x,z),v.y(x,z),r*v.scale,r*v.scale*v.sin,0,from,to);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
// A blow aimed at the local hero draws a ring that closes on them. It turns
// white when a parry will catch it.
export function windups(c,v,actors,partial){
  for(const p of actors.values()){
    const {swing}=p.f;
    if(!swing||!p.f.hp)continue;
    const target=actors.get(swing.seat),left=swing.left-partial,t=clamp01(1-left/swing.from);
    if(!target?.f.hp)continue;
    const threat=swing.seat===0,now=left<=3;
    const dx=target.x-p.x,dz=target.z-p.z,reach=Math.hypot(dx,dz)||1;
    c.save();
    c.globalAlpha=(threat?.85:.3)*(.35+.65*t);
    const color=p.f.team==='enemy'?'#ff6a48':'#8fdcff';
    if(reach>3.8){
      c.setLineDash([5,6]);c.lineWidth=threat?2:1.2;c.strokeStyle=color;
      c.beginPath();c.moveTo(v.x(p.x,p.z),v.y(p.x,p.z,1.1));c.lineTo(v.x(target.x,target.z),v.y(target.x,target.z,1.1));c.stroke();
      c.setLineDash([]);
    }else{
      // Fill the strip of deck the weapon is about to cross.
      const nx=-dz/reach*.62,nz=dx/reach*.62,ex=p.x+dx*(.25+.75*t),ez=p.z+dz*(.25+.75*t);
      c.fillStyle=color+'4d';c.beginPath();
      for(const [a,b] of [[p.x+nx*.6,p.z+nz*.6],[ex+nx*1.5,ez+nz*1.5],[ex-nx*1.5,ez-nz*1.5],[p.x-nx*.6,p.z-nz*.6]])
        c.lineTo(v.x(a,b),v.y(a,b));
      c.closePath();c.fill();
    }
    if(threat)ground(c,v,target.x,target.z,.95+1.5*(1-t),now?'#fffbe6':color,now?4:2.4);
    c.restore();
  }
}
export function stances(c,v,actors,time){
  for(const p of actors.values()){
    const {f}=p;
    if(!f.hp)continue;
    if(f.guard){
      // A bright plate of light in front of the raised weapon.
      const h=1.25,r=v.scale*1.12,x=v.x(p.x+Math.sin(p.heading)*.6,p.z+Math.cos(p.heading)*.6),
        y=v.y(p.x+Math.sin(p.heading)*.6,p.z+Math.cos(p.heading)*.6,h);
      c.save();
      const g=c.createRadialGradient(x,y,r*.2,x,y,r);
      g.addColorStop(0,'#fff6cf14');g.addColorStop(.78,'#ffe9a85c');g.addColorStop(1,'#ffe9a800');
      c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
      c.beginPath();c.arc(x,y,r*.86,0,TAU);c.lineWidth=2.6;c.strokeStyle='#fff3c4';c.stroke();
      c.restore();
    }
    if(f.riposte){
      c.save();c.globalAlpha=.6+.4*Math.sin(time*17);
      ground(c,v,p.x,p.z,1.2,'#ffd34d',3.4);c.restore();
    }
    if(p.dash>.02){
      c.save();c.globalAlpha=.5*p.dash;c.lineCap='round';c.strokeStyle='#e6f4ff';
      const vx=p.ox||0,vz=p.oz||0;
      for(const [side,h] of [[-.35,.5],[0,1.2],[.35,1.9]]){
        c.lineWidth=v.scale*.12;c.beginPath();
        c.moveTo(v.x(p.x+side*.4,p.z+side),v.y(p.x+side*.4,p.z+side,h));
        c.lineTo(v.x(p.x+vx*.8+side*.4,p.z+vz*.8+side),v.y(p.x+vx*.8+side*.4,p.z+vz*.8+side,h));c.stroke();
      }
      c.restore();
    }
  }
}
export function parryBurst(c,v,e,t,reduced){
  const x=v.x(e.tx,e.tz),y=v.y(e.tx,e.tz,1.3),k=v.scale,fade=1-t;
  const g=c.createRadialGradient(x,y,0,x,y,k*2.2);
  g.addColorStop(0,'#fffdf0');g.addColorStop(.3,'#ffe48a99');g.addColorStop(1,'transparent');
  c.save();c.globalAlpha=fade*fade;c.fillStyle=g;c.fillRect(x-k*2.2,y-k*2.2,k*4.4,k*4.4);
  c.globalAlpha=fade;c.strokeStyle='#fff7d2';c.lineCap='round';
  if(!reduced)for(let i=0;i<14;i++){
    const a=i*TAU/14+e.id,near=k*(.3+t*1.5),far=near+k*(i%2?.9:.45)*fade;
    c.lineWidth=i%2?2.6:1.4;c.beginPath();
    c.moveTo(x+Math.cos(a)*near,y+Math.sin(a)*near);c.lineTo(x+Math.cos(a)*far,y+Math.sin(a)*far);c.stroke();
  }
  ground(c,v,e.tx,e.tz,.8+t*2,'#ffe9a8',3*fade+.5);
  c.restore();
}

// Report each effect once, although an online duel can compute the same step
// several times. `cast` marks a new projectile or ground spell.
export function createCues(){
  const seen=new Map();
  let last=-1;
  return d=>{
    const fresh=[],opening=last<0||d.tick<last-12;
    if(opening)seen.clear();
    const report=(key,cue)=>{
      if(seen.has(key))return;
      seen.set(key,d.tick);
      if(!opening)fresh.push(cue);
    };
    for(const e of d.effects)report(e.kind+e.seat+'@'+(d.tick-e.maxLife+e.life),e);
    for(const [list,key] of [[d.shots,'left'],[d.zones,'life']])for(const p of list){
      const tag='cast'+p.seat+p.action;
      if(seen.has(tag)&&d.tick-seen.get(tag)<30)continue;
      seen.delete(tag);report(tag,{...p,kind:'cast',ground:key==='life'});
    }
    for(const f of d.fighters)if(f.swing)report('swing'+f.seat+'@'+(d.tick-f.swing.from+f.swing.left),{kind:'swing',seat:f.seat,at:f.swing.seat,x:f.x,z:f.z});
    if(seen.size>400)for(const [key,tick] of seen)if(d.tick-tick>60)seen.delete(key);
    last=d.tick;
    return fresh;
  };
}
