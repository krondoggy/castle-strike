import { castleFocus, FIELD, YARD_WIDTH, CAMPS } from './board.js';
import { KEEP_X, COLORS } from './lineup.js';

const clamp=x=>Math.max(-KEEP_X,Math.min(KEEP_X,x));
export function lanePoint(fraction){return Math.round(clamp((fraction*2-1)*KEEP_X));}

// World-space positions only. The minimap never includes formation previews.
export function initRadar(jump){
  const bar=document.getElementById('lane'),map=document.getElementById('radar');
  const c=map.getContext('2d');
  let drag=null,last=null,fort=KEEP_X-5;
  // The HUD has just written new styles. Reading clientWidth every tick
  // forces synchronous layout, even when the map dimensions haven't changed.
  let size;
  if(typeof ResizeObserver!=='undefined'){
    new ResizeObserver(([entry])=>{size=entry.contentRect;}).observe(map);
  }
  function scroll(e){
    const r=map.getBoundingClientRect();
    const x=lanePoint((e.clientX-r.left)/r.width);
    if(last!==x)jump(x);
    last=x;
  }
  map.onpointerdown=e=>{
    if(drag!==null||e.button!==0)return;
    drag=e.pointerId;last=null;map.setPointerCapture(drag);scroll(e);
  };
  map.onpointermove=e=>{if(drag===e.pointerId)scroll(e);};
  map.onlostpointercapture=()=>{drag=last=null;};
  map.onkeydown=e=>{
    const x=+map.getAttribute('aria-valuenow');
    const next={ArrowLeft:x-10,ArrowRight:x+10,Home:-KEEP_X,End:KEEP_X,Enter:0}[e.key];
    if(typeof next==='number'){e.preventDefault();jump(clamp(next));}
  };
  for(const b of bar.querySelectorAll('button')){
    b.onclick=()=>jump((b.dataset.nav==='west'?-1:1)*fort);
  }
  return (state,field,owner)=>{
    fort=castleFocus(state);
    // Keep the lane in the empty space to the left of the formation.
    // A centered lane used to sit immediately behind the formation title.
    if(field.editing&&!field.baseOnly){
      const left=field.project(CAMPS[0].x-YARD_WIDTH/2,CAMPS[0].z).x;
      const available=Math.min(320,Math.floor(left)-35);
      if(available>=200&&bar.style.width!==available+'px')bar.style.width=available+'px';
      if(available<200||field.cameraTarget||field.viewHeight<300||!state.wave){
        if(!bar.hidden)bar.hidden=true;
        return;
      }
    }else if(bar.style.width)bar.style.removeProperty('width');
    const hidden=state.status!=='playing'||field.overview||field.baseOnly;
    if(bar.hidden!==hidden)bar.hidden=hidden;
    if(hidden)return;
    const width=Math.round(size?.width||map.clientWidth),h=Math.round(size?.height||map.clientHeight);
    const k=Math.min(2,window.devicePixelRatio||1);
    if(!width||!h)return;
    const w=Math.round(width*k),height=Math.round(h*k);
    if(map.width!==w||map.height!==height){map.width=w;map.height=height;}
    c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,width,h);
    const px=x=>(x/KEEP_X+1)*width*.5;
    const cy=h/2,scaleZ=(cy-3)/FIELD.battlefieldZ;
    const position=String(Math.round(clamp(field.center.x)));
    if(map.getAttribute('aria-valuenow')!==position)map.setAttribute('aria-valuenow',position);
    c.fillStyle='#473729';c.fillRect(0,cy-FIELD.bridgeZ*scaleZ,width,2*FIELD.bridgeZ*scaleZ);
    const edge=state.muster.gates||state.muster.fieldV2?FIELD.bridgeX:8;
    c.fillStyle='#76604b';c.fillRect(px(-edge),2,px(edge)-px(-edge),h-4);
    c.fillStyle='#b8a07b';for(const x of [-edge,edge])c.fillRect(px(x)-.5,2,1,h-4);
    c.fillStyle='#c59d6255';c.fillRect(0,cy-.5,width,1);
    c.fillStyle=owner>0?'#50bff5':owner<0?'#fc735e':'#cca761';
    c.save();c.translate(width/2,cy);c.rotate(Math.PI/4);c.fillRect(-4,-4,8,8);c.restore();
    for(const b of state.structures){
      if(b.kind==='gate'){
        const x=px(b.x),span=h-6,gap=span*(b.hp>0?b.open*.5:.84);
        c.fillStyle=b.hp<=0?'#877159':b.team==='player'?'#93dbff':'#ff9984';
        c.fillRect(x-1,3,2,(span-gap)/2);
        c.fillRect(x-1,cy+gap/2,2,(span-gap)/2);
        continue;
      }
      if(b.kind==='castle'&&state.muster.fieldV2){
        const x=px(b.x);
        c.fillStyle=b.team==='player'?'#93dbff':'#ff9984';
        c.fillRect(x-4,cy-3,8,7);
        for(const dx of [-4,-1,2])c.fillRect(x+dx,cy-5,2,2);
        c.fillStyle='#241917';c.fillRect(x-1,cy+1,2,3);
        continue;
      }
      if(b.kind!=='tower')continue;
      const x=px(b.x),y=cy+Math.sign(b.z)*(cy-5);
      c.fillStyle=b.hp>0?b.team==='player'?'#93dbff':'#ff9984':'#474746';
      c.fillRect(x-3,y-2.5,6,5);
      c.fillRect(x-3,y-4,1.5,2);c.fillRect(x+1.5,y-4,1.5,2);
    }
    for(const u of state.units){
      if(u.hp<=0)continue;
      const x=px(u.x),y=cy+u.z*scaleZ;
      c.fillStyle=COLORS[u.commander];
      c.beginPath();c.arc(x,y,u.summonedBy?1.3:2.35,0,Math.PI*2);c.fill();
      c.strokeStyle='#05070ba6';c.lineWidth=.7;c.stroke();
    }
    if(!field.editing){
      const x=px(field.center.x-field.width/2),size=px(field.width)-px(0);
      c.strokeStyle='#ffdd92';c.lineWidth=1;
      c.fillStyle='#ffe6a014';c.fillRect(x,1,size,h-2);c.strokeRect(x,1,size,h-2);
    }
  };
}
