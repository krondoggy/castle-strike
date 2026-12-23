import { OBJECTIVES, assignedFlank } from './objectives.js';
import { pointOf } from './board.js';

const $=id=>document.getElementById(id);
const change=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const paths={
  shrine:'M2 21h20M4 18h16M7 15V9l5-6 5 6v6M12 8v5M9.5 10.5h5',
  camp:'M2 20 14 3M22 20 10 3M2 20h20M9 20l3-6 3 6M5 4h-3v6',
  mine:'M2 19h20M4 18v-7l8-8 8 8v7M8 18v-6h8v6M4 12h4m8 0h4M2 10l10-8 10 8',
  outpost:'M4 21h16l-2-11 3-2V3h-4v3h-3V3h-4v3H7V3H3v5l3 2ZM6 10h12m-8 10v-4a2 2 0 0 1 4 0v4',
  titan:'M4 8 2 3l6 3 4-4 4 4 6-3-2 5-1 9-7 5-7-5ZM7 10l3 1m4 0 3-1m-8 6 3-1 3 1',
};
function timer(ends,tick){
  const t=Math.max(0,Math.ceil((ends-tick)/10));
  return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}

// Keep the 100 slot indices untouched. The board tint and radar pennant
// are purely decorative, so they cannot intercept a drop or camera pan.
export function initObjectiveUI(clearHints){
  const field=$('field'),board=$('board'),mini=$('mini'),lane=$('lane');
  const head=$('formation-trim').querySelector('.formation-head');
  const badge=document.createElement('button');
  badge.type='button';badge.id='objective-banner';badge.className='hint-seal';badge.hidden=true;
  badge.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>'+
    '<b></b><small></small><em></em><span aria-hidden="true"></span>';
  const [icon,name,detail,clock,bar]=badge.children;
  const alert=document.createElement('span');
  alert.className='sr-only';alert.setAttribute('role','status');
  field.append(badge,alert);
  let prev,slots,order,count=0;
  function mark(o,m){
    const side=o?.side||'';
    if(side!==(board.dataset.flank||'')){
      for(const el of [board,mini,lane]){
        if(side)el.dataset.flank=side;
        else delete el.dataset.flank;
      }
      slots=null;
    }
    const army=m.leaders[0].slots,last=m.log.at(-1);
    if(army===slots&&last===order)return;
    slots=army;order=last;count=0;
    for(let j=0;j<army.length;j++){
      const troop=army[j];
      const follows=!!(o&&troop&&assignedFlank(pointOf(j,troop).z,o));
      if(follows)count++;
      board.children[j].toggleAttribute('data-flanker',follows);
    }
  }
  return s=>{
    const m=s.muster,o=m.objective;
    if(!o||m.interlude||s.status!=='playing'){
      if(!badge.hidden){
        if(badge.getAttribute('aria-expanded')==='true')clearHints();
        badge.hidden=true;prev=null;alert.textContent='';
        mark(null,m);
      }
      return;
    }
    const {name:title,reward}=OBJECTIVES[o.kind];
    const active=o.phase==='active',warning=o.phase==='warning',open=active||warning;
    const side=o.side==='north'?'North':'South',neutral=!!OBJECTIVES[o.kind].health;
    const team=o.winner==='player'?'Allies':'Enemy';
    const result=o.phase==='expired'?(neutral&&o.hp===0?'Draw':'Expired'):team+' won';
    const progress=neutral?o.hp:Math.abs(o.progress);
    const amount=Math.round(100*progress);
    const editing=!board.hidden;
    mark(open?o:null,m);
    // Narrow yards have no margin for a second panel. Borrow the caption
    // until the player selects a troop or starts dragging a recruit.
    const dock=editing&&lane.hidden?head:field;
    if(badge.parentElement!==dock){
      if(badge.getAttribute('aria-expanded')==='true')clearHints();
      dock.append(badge);
    }
    if(badge.hidden)badge.hidden=false;
    const id=[o.kind,o.wave,o.side,o.phase,o.winner,o.contested,Math.sign(o.progress)].join('/');
    if(prev!==id){
      prev=id;
      badge.dataset.phase=o.phase;
      badge.dataset.side=o.side;
      icon.firstChild.setAttribute('d',paths[o.kind]);
      change(name,title);
      const where=side+' · Wave '+o.wave;
      const state=warning?'Upcoming':!open?result:o.contested?'Contested':'Active';
      change(alert,title+' · '+where+' · '+state);
      const rows=o.side==='north'?'top':'bottom';
      const goal=neutral?'Most damage wins when the defenders fall.':'Capture stops while both teams are inside.';
      const lead=neutral&&active&&o.progress?' '+(o.progress>0?'Allies':'Enemies')+' lead.':'';
      badge.dataset.hint=title+' · '+where+'\n'+(open?
        'Troops in the '+rows+' three rows '+(neutral?'fight':'capture')+' automatically. '+goal+lead:
        result)+'\n'+reward;
      bar.hidden=!active;
    }
    const lead=o.progress>0?'Allies':'Enemy';
    const status=!open?result:editing?count+' assigned':warning?'Wave '+o.wave:
      neutral?amount+'% HP':o.contested?'Contested':amount?lead+' '+amount+'%':'Open';
    change(detail,side+' · '+status);
    change(clock,open?timer(o.ends,m.tick):'');
    const color=!open?o.winner:!neutral&&o.contested?'contested':active&&o.progress?(o.progress>0?'player':'enemy'):'';
    if(badge.dataset.lead!==(color||''))badge.dataset.lead=color||'';
    if(active&&bar.style.width!==amount+'%')bar.style.width=amount+'%';
  };
}
