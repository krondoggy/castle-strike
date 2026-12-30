import { canSwap, centerOf, depthScale, distance, fits, openSlot, pointAt, pointOf, radius, FILES, RANKS, YARD_WIDTH, YARD_DEPTH } from './board.js';
import { placementHint } from './armies.js';
import { portrait } from './cards.js';
import { fingerLift, LIFT, phoneShape } from './phone.js';

export function locateMarker(node,p,id){
  const x=(p.x/YARD_WIDTH+.5)*100+'%',y=(p.z/YARD_DEPTH+.5)*100+'%';
  if(node._x!==x){node.style.left=x;node._x=x;}
  if(node._y!==y){node.style.top=y;node._y=y;}
  if(node._body!==id){
    const d=id?radius(id)*200:0;
    node.style.width=id?d/depthScale/YARD_WIDTH+'%':'';
    node.style.height=id?d/YARD_DEPTH+'%':'';
    node._body=id;
  }
}

// Generous selection targets help on a phone. A valid drop always takes
// precedence over a nearby selection target, even inside a packed line.
function nearest(slots,p,except=-1,select=false,models=false){
  let hit=-1,best=Infinity;
  slots.forEach((u,j)=>{
    if(!u||j===except)return;
    const d=distance(p,pointOf(j,u));
    if(d<=radius(u.id)*(select?2.15:1)&&d<best){hit=j;best=d;}
  });
  // The silhouette extends above the ring. Let the head of a model
  // start a drag when no closer footprint has claimed the pointer.
  if(models&&select&&hit<0){
    slots.forEach((u,j)=>{
      if(!u||j===except)return;
      const q=pointOf(j,u),h=q.z-p.z;
      if(h>0&&h<1.95&&Math.abs(p.x-q.x)*depthScale<radius(u.id)&&h<best){hit=j;best=h;}
    });
  }
  return hit;
}
// Fingers are blunt. When a touch lands a little too close to another troop,
// use the nearest open ground within a step or so instead of refusing it.
export function clearSpot(army,point,from,id,snap=false){
  let best=null,near=Infinity;
  const test=p=>{
    const d=distance(p,point);
    if(d<near&&fits(army,p,from??-1,id)){best=p;near=d;}
  };
  if(snap){
    for(let j=0;j<RANKS*FILES;j++){
      const p=centerOf(j);
      if(distance(p,point)<=3.2)test(p);
    }
    return best;
  }
  for(let ring=.2;ring<=2.4&&!best;ring+=.2){
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,x=point.x+Math.cos(a)*ring,z=point.z+Math.sin(a)*ring;
      test(pointAt(.5+x/YARD_WIDTH,.5+z/YARD_DEPTH,id));
    }
  }
  return best;
}
// Resolve the same order for preview and release. A slot is only an order
// identifier, so a snap target may already be occupied by an off-grid troop
// stored elsewhere. Always test actual footprints, including for swaps.
export function placementTarget(army,x,y,from,recruit,snap,carrying=false,models=false,tradition,nudge=false){
  const id=from!==null?army[from]?.id:recruit;
  const raw=pointAt(x,y,id);
  if(!id)return {hit:nearest(army,raw,-1,true,models)};
  // Use the pointer coordinates before the free-placement rounding and
  // edge clamping. Exact grid boundaries belong to the next square.
  const cell=(fraction,n)=>Math.min(n-1,Math.floor(fraction*n));
  let point=snap?centerOf(cell(y,FILES)*RANKS+cell(x,RANKS)):raw;
  const except=carrying?from:-1;
  let hit=nearest(army,point,except);
  // A direct tap on a previously free-placed unit still targets that unit.
  if(snap&&from!==null){
    const direct=nearest(army,raw,except);
    if(direct>=0)hit=direct;
  }
  if(from===hit)return {hit};
  const swap=from!==null&&hit>=0;
  if(carrying&&!swap){
    const start=pointOf(from,army[from]);
    if(start.x===point.x&&start.z===point.z)return null;
  }
  if(nudge&&!swap&&!fits(army,point,from,id))point=clearSpot(army,point,from,id,snap)||point;
  const to=swap?hit:openSlot(army,point,from??-1);
  const ok=swap?canSwap(army,from,hit):to>=0&&fits(army,point,from,id);
  let state=!ok?'blocked':swap?'swap':'clear';
  if(ok&&!swap){
    const plan=from===null?army:army.slice();
    if(from!==null)plan[from]=null;
    state=placementHint(plan,to,id,point,tradition)||state;
  }
  return {id,point,from,hit,to,swap,carrying,state,snap:snap&&!swap};
}

export function bindPlacement(board,{slots,recruit,selected,choose,move,blocked,cancel,snap=()=>false,tradition=()=>undefined}){
  const ghost=document.createElement('span');
  ghost.setAttribute('aria-hidden','true');
  ghost.className='marker';ghost.hidden=true;board.append(ghost);
  let drag=null;
  const models=()=>board.id==='board'&&!board.classList.contains('tokens');
  function hidePreview(){
    ghost.hidden=true;
    board.classList.remove('dragging');
  }
  function clear(){
    const held=drag;
    drag=null;
    if(held&&board.hasPointerCapture(held.id))board.releasePointerCapture(held.id);
    hidePreview();
  }
  function intent(e,rect=board.getBoundingClientRect()){
    const touch=e.pointerType==='touch';
    // Cards are always carried above the finger. On the yard the lift grows
    // with the drag, so a tap lands where it was made.
    const travel=drag?Math.hypot(e.clientX-drag.x,e.clientY-drag.y):Infinity;
    const lift=touch&&board.id==='board'?drag?drag.peak=Math.max(drag.peak,fingerLift(travel)):LIFT:0;
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-lift-rect.top)/rect.height;
    if(x<0||x>1||y<0||y>1||!rect.width||!rect.height)return null;
    if(drag&&!drag.moved){
      // A little finger drift should inspect a troop, not move it.
      drag.moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>(e.pointerType==='touch'?8:3);
      if(!drag.moved&&drag.source>=0&&(selected()===null||selected()===drag.source))return {hit:drag.source};
    }
    const carrying=drag?.moved&&drag.source>=0;
    const from=carrying?drag.source:selected();
    return placementTarget(slots(),x,y,from,recruit(),snap(),carrying,models(),tradition(),touch);
  }
  function preview(e){
    if(drag&&e.pointerId!==drag.id)return;
    const rect=board.getBoundingClientRect(),action=intent(e,rect);
    if(!action?.id){hidePreview();return;}
    const {id,point,hit,swap,carrying,state}=action;
    const target=swap?pointOf(hit,slots()[hit]):point;
    locateMarker(ghost,target,id);
    ghost.hidden=false;
    ghost.classList.toggle('snapped',action.snap);
    ghost.classList.toggle('touch',e.pointerType==='touch');
    ghost.classList.toggle('near-top',target.z<0&&rect.height*(target.z/YARD_DEPTH+.5)<62);
    if(ghost.dataset.state!==state)ghost.dataset.state=state;
    if(ghost.dataset.id!==id){
      ghost.innerHTML=portrait(id)+'<b></b>';
      ghost.dataset.id=id;
      // Express one grid square relative to the troop's projected footprint.
      ghost.style.setProperty('--yard-x',YARD_WIDTH*depthScale/(2*radius(id)));
      ghost.style.setProperty('--yard-z',YARD_DEPTH/(2*radius(id)));
    }
    const symbol=state==='blocked'?'×':swap?'⇄':state==='clear'?(e.pointerType==='touch'?'✓':''):'✦';
    if(ghost.lastChild.textContent!==symbol)ghost.lastChild.textContent=symbol;
    board.classList.toggle('dragging',!!carrying);
  }
  function drop(e){
    const action=intent(e);
    if(!action){cancel();return;}
    clear();
    const {id,from,hit,point,to,swap,state}=action;
    if(!id){if(hit>=0)choose(hit,e.shiftKey);return;}
    if(state==='blocked')blocked(swap);
    else if(swap)move(from,to);
    else if(from!==null)move(from,to,point);
    else choose(to,e.shiftKey,point);
  }
  board.onpointerdown=e=>{
    if(e.button!==0||drag||!e.isPrimary)return;
    const r=board.getBoundingClientRect();
    const p=pointAt((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
    const source=recruit()?-1:nearest(slots(),p,-1,selected()===null,models());
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,source,moved:false,peak:0};
    board.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch')preview(e);
  };
  board.onpointermove=preview;
  board.onpointerleave=hidePreview;
  board.onlostpointercapture=board.onpointercancel=e=>{
    if(e.pointerId===drag?.id&&(e.type==='pointercancel'||e.target===board))cancel();
  };
  board.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return;
    if(e.button===0)drop(e);else cancel();
  };
  return {clear,preview,drop,get active(){return !!drag;},get hint(){return ghost.hidden?'':ghost.dataset.state;}};
}

// Capture the card only after a real drag. Taps still select it, and a
// horizontal swipe scrolls the roster on narrow screens.
export function bindRecruitDrag(roster,placement,{enabled,pick,chosen,cancel}){
  let press=null,dragged=false;
  function clear(){
    if(!press)return;
    const {id}=press;
    press=null;
    dragged=true; // Swallow the click generated when a cancelled press is released.
    roster.classList.remove('carrying');
    if(roster.hasPointerCapture(id))roster.releasePointerCapture(id);
  }
  roster.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    dragged=false;
    const card=e.target.closest('[data-unit]');
    if(card&&enabled())press={card,id:e.pointerId,x:e.clientX,y:e.clientY,beside:phoneShape()==='wide'};
  });
  // A fast flick may already be outside the tray on the first move.
  window.addEventListener('pointermove',e=>{
    if(press?.id!==e.pointerId)return;
    if(!dragged){
      const up=press.y-e.clientY,left=press.x-e.clientX;
      // Cards beside the field are pulled sideways onto it. Those below go up.
      const [out,along]=press.beside?[left,Math.abs(up)]:[up,Math.abs(left)];
      if(out<7)return;
      if(e.pointerType==='touch'&&along>out){press=null;return;}
      dragged=true;
      const held=press,id=held.card.dataset.unit;
      press=null; // Picking the card clears the previous selection and its captures.
      pick(id);
      if(chosen()!==id)return;
      press=held;
      roster.setPointerCapture(e.pointerId);
      roster.classList.add('carrying');
    }
    placement.preview(e);
  });
  function end(e){
    if(press?.id!==e.pointerId)return;
    if(!dragged){press=null;return;}
    clear();
    if(e.type==='pointerup'&&e.button===0&&chosen())placement.drop(e);
    else cancel();
  }
  window.addEventListener('pointerup',end);
  window.addEventListener('pointercancel',end);
  roster.addEventListener('lostpointercapture',e=>{if(e.target===roster)end(e);});
  roster.addEventListener('click',e=>{
    if(dragged&&e.detail){dragged=false;e.preventDefault();e.stopImmediatePropagation();}
  },true);
  return {clear,get active(){return !!press;}};
}

// Undo issues normal game commands, so saves, replays and gold all agree.
// Once battle begins only moves are reversible. Sales then have a cost.
export function formationHistory(){
  const past=[],future=[];
  function reset(){past.length=future.length=0;}
  function record(cmd,oldPoint,swapped,prep){
    const {slot,to,type}=cmd;
    let inverse;
    // A formation snapshot lasts until the first manual positional edit.
    if(type==='formation'){
      reset();
      inverse={type,id:cmd.id==='apply'?'restore':'apply'};
    }else if(type==='move')inverse={type,slot:to,to:slot,point:swapped?undefined:oldPoint};
    else if(type==='recruit'&&prep)inverse={type:'sell',slot};
    else{
      if(['recruit','sell','start','upgrade'].includes(type))reset();
      return;
    }
    if(past.at(-1)?.redo.type==='formation')reset();
    future.length=0;
    past.push({undo:inverse,redo:cmd});
    if(past.length>64)past.shift();
  }
  function apply(redo,order){
    const source=redo?future:past,entry=source.at(-1);
    if(!entry)return;
    const {type,...params}=redo?entry.redo:entry.undo;
    if(order(type,params,true))(redo?past:future).push(source.pop());
  }
  return {reset,record,apply,get canUndo(){return !!past.length;},get canRedo(){return !!future.length;}};
}
