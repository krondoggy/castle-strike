import { WAVE, firstWave, teamSize, matchTick } from './lineup.js';
import { PEASANT_COST, opening } from './frontier.js';
import { TROOPS } from './armies.js';
import { BASE_INCOME, TOWER_BOUNTY } from './direct.js';

// Every new battle holds its clock at zero while the players read the
// instructions. The hold never enters the simulation, so replays and saved
// battles are the same with or without it.
export const PREGAME_MS=30_000;

// Shared by the arena and the friend host. The battle starts when the
// countdown ends, or as soon as every player still here has closed it.
// A battle that continues after a restart passes who had closed it.
export function createHold(length,seats,time,closed=seats.map(()=>false)){
  let start=time+length;
  return {
    get start(){return start;},
    get closed(){return closed;},
    active:now=>now<start,
    close(i,now,here=seats.map((_,j)=>j)){
      if(i!==undefined)closed[i]=true;
      if(now<start&&here.every(j=>closed[j]))start=now;
    },
    // Only sent during the countdown, to keep regular replies small. Players
    // who left have no name here.
    report:(i,now,names)=>now<start?{pregame:{left:start-now,closed:closed[i],
      waiting:names.filter((name,j)=>name&&j!==i&&!closed[j])}}:{},
  };
}

export function initPregame({show,portrait,onStart}){
  const $=id=>document.getElementById(id);
  const dialog=$('pregame'),chip=$('pregame-wait');
  let match=null,left=0,together=false;
  const remaining=()=>match.online?match.pregame.left:left;
  const seconds=()=>Math.max(1,Math.ceil(remaining()/1000));
  const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  function draw(){
    const count=String(seconds());
    set('pregame-clock',count);
    if(!match.online)return;
    const {closed,waiting}=match.pregame;
    // A player who reconnects doesn't have to close the instructions again.
    if(closed&&dialog.open)dialog.close();
    if(chip.hidden!==!closed)chip.hidden=!closed;
    set('pregame-count',count);
    set('pregame-names',waiting.length?'Waiting for '+waiting.join(' and '):'Get ready');
  }
  function reset(){
    match=null;
    chip.hidden=true;
    if(dialog.open)dialog.close();
  }
  function start(){
    reset();
    onStart();
  }
  dialog.addEventListener('close',()=>{
    // The event can arrive after the next battle has opened the dialog again.
    if(!match||dialog.open||remaining()<=0)return;
    if(match.online){
      if(!match.pregame.closed)match.closePregame();
      draw();
    }else start();
  });
  $('pregame-start').onclick=()=>dialog.close();
  return {
    get active(){return !!match;},
    get seconds(){return seconds();},
    reset,
    begin(next){
      reset();
      const s=next.state,m=s.muster;
      if(next.online?!(next.pregame.left>0):!opening(s)||matchTick(m)>0||m.practice)return;
      match=next;left=PREGAME_MS;
      together=!!next.online&&!next.solo;
      const {peasants,slots,goldMines}=m.leaders[0],every=teamSize(s)*WAVE/10;
      dialog.dataset.house=s.faction;
      $('pregame-unit').innerHTML=portrait(TROOPS[s.faction][0].id);
      if(m.direct){
        set('pregame-crew','Gold arrives on its own');
        set('pregame-crew-note','You earn '+BASE_INCOME+' gold every 10 seconds. '+(goldMines?'Build more gold mines':'Build gold mines')+' to earn more.');
        set('pregame-goal',(m.fieldV2?'Cross midfield and clear enemy crossers.':'Hold the bridge for extra gold.')+' Destroying their tower pays '+TOWER_BOUNTY+' gold.');
      }else{
        set('pregame-goal','Hold the bridge for extra gold and bring siege to break enemy gates.');
        set('pregame-crew',peasants.length?'Hire more peasants':'Hire peasants');
        set('pregame-crew-note','Open your town and hire them for '+PEASANT_COST+' gold each. Miners bring in gold and woodcutters bring in lumber.');
      }
      set('pregame-line',slots.some(Boolean)?'Add to your formation':'Build your formation');
      set('pregame-march-note','The first wave leaves '+firstWave(m)+' seconds after the battle starts. Your troops march again every '+every+' seconds.');
      set('pregame-start',together?'I’m ready':'Start now');
      set('pregame-status',together?'Buying opens for everyone when the battle starts.':
        'Buying opens when the battle starts.');
      if(!next.online||!next.pregame.closed)show(dialog);
      draw();
    },
    // Returns true while the battle is held. A hidden tab holds a solo
    // countdown too, because no frames arrive.
    update(ms){
      if(!match)return false;
      left-=ms;
      if(remaining()<=0){start();return false;}
      draw();
      return true;
    },
  };
}
