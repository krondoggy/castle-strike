import { CARDS } from './armies.js';
import { portrait } from './cards.js';
import { FIELD } from './board.js';
import { isDuelWave, timeToWave, WAVE } from './lineup.js';
import { crowns, decree, rumor, OATHS } from './lore.js';

// Seconds left in the wave when the kings call their champions to the bridge.
export const SUMMON=10;
const HOLD={rumor:5000,decree:7500,summon:2600,oath:4500};

// A duel is announced in three steps on the simulation clock: a rumor two
// waves ahead, the decree one wave ahead, and the call to the bridge.
export function herald(s,seconds){
  if(isDuelWave(s.wave+2))return seconds>SUMMON?'rumor':null;
  if(!isDuelWave(s.wave+1))return null;
  return seconds<=SUMMON?'summon':'decree';
}

const champions=(team,seats)=>'<div class="decree-side '+team+'">'+seats.map(l=>
  '<span class="decree-face">'+portrait(l.heroChoice)+'<b>'+CARDS[l.heroChoice].name+'</b></span>').join('')+'</div>';

export function initRoyalDecree(audio){
  const field=document.getElementById('field'),scroll=document.createElement('aside');
  scroll.id='royal-decree';scroll.hidden=true;
  scroll.setAttribute('role','status');
  field.append(scroll);
  let shown,left=0,last=0,since=0,clock;
  function post(kind,html,cue){
    scroll.className='';scroll.dataset.kind=kind;
    scroll.innerHTML='<div class="decree-sheet">'+html+'</div>';
    clock=scroll.querySelector('.decree-clock');
    scroll.hidden=false;
    left=HOLD[kind];since=last=performance.now();
    audio.play(cue);
  }
  function hide(){
    left=0;scroll.hidden=true;clock=null;
  }
  // Fold the scroll on the first press on the field, once there has been a
  // moment to read it. It never intercepts the press itself.
  field.addEventListener('pointerdown',()=>{
    if(left>400&&performance.now()-since>1200)left=400;
  },true);
  function age(paused){
    const now=performance.now();
    // Hold the scroll open while the match is paused or a window covers it.
    if(!paused&&!document.querySelector('dialog[open]'))left-=now-last;
    last=now;
    if(left<=0)hide();
    else scroll.classList.toggle('folding',left<=400);
  }
  return {
    swear(id,king){
      post('oath','<small>A champion is sworn</small><div class="decree-duel"><span class="decree-face">'+portrait(id)+'</span>'+
        '<div><strong>'+CARDS[id].name+'</strong><p>“'+OATHS[id]+'”</p></div></div><em>Sworn to '+king+'</em>','duel-warning');
    },
    update(s,seconds){
      if(!s){shown=null;if(!scroll.hidden)hide();return;}
      const step=herald(s,seconds),key=step&&step+s.wave;
      if(step&&key!==shown){
        const {leaders,teamSize:n,seed}=s.muster,wave=s.wave+1;
        if(step==='rumor')
          post(step,'<small>A rumor on the road</small><p>'+rumor(wave+1,seed)+'</p><em>A duel is near · Wave '+(wave+1)+'</em>','select');
        else if(step==='decree'){
          post(step,'<small>By royal decree</small><strong>A duel of champions</strong><p>'+decree(leaders,wave,seed)+'</p>'+
            '<div class="decree-duel">'+champions('west',leaders.slice(0,n))+'<i aria-hidden="true">vs</i>'+
            champions('east',leaders.slice(3,3+n))+'</div><em>You take control on the bridge in <b class="decree-clock"></b></em>','duel-warning');
        }else post(step,'<strong>'+(n>1?'Champions':CARDS[leaders[0].heroChoice].name)+', to the bridge!</strong>'+
          '<p>The kings are watching.</p>','duel-warning');
      }
      shown=key;
      if(scroll.hidden)return;
      age(s.paused);
      if(clock){
        const text=seconds+'s';
        if(clock.textContent!==text)clock.textContent=text;
      }
    },
  };
}

// Mark the place of the coming duel on the bridge itself, in both renderers.
// The half circles carry the team colors and close as the time runs down.
export function paintDuelGround(field,s){
  const m=s.muster;
  if(!m.heroDraft||m.practice||m.interlude||s.status!=='playing'||!isDuelWave(s.wave+1))return;
  const k=field.viewWidth/field.width,r=Math.min(7.5,FIELD.bridgeZ-1.5);
  if(field.editing||Math.abs(field.center.x)>field.width/2+r)return;
  const y=field.groundHeight(0,0),p=field.project(0,0,y);
  const rx=Math.abs(field.project(r,0,y).x-p.x),ry=Math.abs(field.project(0,r,y).y-p.y);
  if(p.y+ry<0||p.y-ry>field.viewHeight)return;
  const seconds=timeToWave(s),c=field.ink,calm=field.reducedMotion;
  const beat=calm?1:.82+.18*Math.sin(field.clock*(seconds<=SUMMON?7:2.6));
  const elapsed=1-seconds*10/WAVE,appear=calm?1:Math.min(1,elapsed*WAVE/8);
  c.save();
  c.globalAlpha=appear;
  c.translate(p.x,p.y);
  c.save();c.scale(1,ry/rx);
  const glow=c.createRadialGradient(0,0,rx*.15,0,0,rx);
  glow.addColorStop(0,'#ffd98100');glow.addColorStop(.72,'#ffcb6126');glow.addColorStop(1,'#ffb54d66');
  c.fillStyle=glow;c.beginPath();c.arc(0,0,rx,0,Math.PI*2);c.fill();
  c.lineCap='butt';
  for(const [radius,width,color] of [[rx,Math.max(4,rx*.062),'#1a1013b0'],[rx,Math.max(2,rx*.026),'#ffdc8f']]){
    c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();
  }
  c.globalAlpha=appear*beat;c.lineWidth=Math.max(3,rx*.075);
  for(const [side,color] of [[1,'#5cc4ff'],[-1,'#ff7156']]){
    c.strokeStyle=color;c.beginPath();
    c.arc(0,0,rx*.87,Math.PI/2,Math.PI/2+side*Math.PI*elapsed,side<0);c.stroke();
  }
  c.restore();
  // Keep the lettering upright and readable at every zoom.
  c.globalAlpha=appear;
  const size=Math.max(13,Math.min(30,k*1.9)),top=-Math.min(ry*.18,size*.4);
  blades(c,0,top-size*2.15,size*.92,beat);
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  const write=(text,at,font,color)=>{
    c.font=font;c.lineWidth=Math.max(3,size*.24);c.strokeStyle='#170c0ae0';
    c.strokeText(text,0,at);c.fillStyle=color;c.fillText(text,0,at);
  };
  write('Champions duel here',top-size*.55,'800 '+size*.86+'px Cinzel, Georgia, serif','#ffe6ac');
  write(Math.ceil(seconds)+'s',top+size*.72,'800 '+size*1.35+'px Cinzel, Georgia, serif',seconds<=SUMMON?'#ff9c6b':'#ffffff');
  c.restore();
}
function blades(c,x,y,size,glow){
  c.save();c.translate(x,y);
  c.shadowColor='#ffb54d';c.shadowBlur=9*glow;
  for(const side of [-1,1]){
    c.save();c.rotate(side*Math.PI/4);
    c.fillStyle='#1a1013';c.fillRect(-size*.16,-size*1.05,size*.32,size*2.05);
    c.shadowBlur=0;
    c.fillStyle='#e8eef4';c.beginPath();
    c.moveTo(-size*.09,size*.4);c.lineTo(-size*.09,-size*.78);c.lineTo(0,-size);c.lineTo(size*.09,-size*.78);c.lineTo(size*.09,size*.4);c.fill();
    c.fillStyle='#d9a550';c.fillRect(-size*.36,size*.4,size*.72,size*.14);c.fillRect(-size*.07,size*.5,size*.14,size*.42);
    c.restore();
  }
  c.restore();
}
